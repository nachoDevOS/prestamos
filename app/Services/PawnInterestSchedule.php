<?php

namespace App\Services;

use App\Enums\PawnStatus;
use App\Models\Pawn;
use App\Models\PawnInterest;
use App\Models\PawnPayment;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use LogicException;

/** Cada corte se calcula desde el desembolso, incluso después de un febrero corto. */
class PawnInterestSchedule
{
    public function cutoff(Pawn $pawn, int $period): CarbonImmutable
    {
        return $pawn->disbursed_at->toImmutable()->startOfDay()->addMonthsNoOverflow($period);
    }

    private function calendarMonths(Pawn $pawn, CarbonInterface $date): int
    {
        $start = $pawn->disbursed_at;

        return ($date->year - $start->year) * 12 + $date->month - $start->month;
    }

    public function covered(Pawn $pawn): int
    {
        return $this->calendarMonths($pawn, $pawn->interest_paid_until);
    }

    public function started(Pawn $pawn, CarbonImmutable $date): int
    {
        $months = max(0, $this->calendarMonths($pawn, $date));

        return $months + (int) $date->startOfDay()->greaterThan($this->cutoff($pawn, $months));
    }

    public function monthlyCents(Pawn $pawn): int
    {
        return (int) round(Money::cents($pawn->principal_balance) * (float) $pawn->monthly_interest_rate / 100);
    }

    /**
     * Solo proyecta los meses que todavía no generó la tarea diaria.
     *
     * @param  iterable<PawnInterest>  $periods
     */
    public function pendingCents(int $covered, int $months, int $monthly, iterable $periods): int
    {
        $total = $monthly * $months;
        foreach ($periods as $period) {
            if ($period->pawn_payment_id === null && $period->period_number > $covered && $period->period_number <= $covered + $months) {
                $total += Money::cents($period->interest_amount) - $monthly;
            }
        }

        return $total;
    }

    /**
     * Los períodos en cero acompañan al cobro sin consumir el cupo de 24 meses con importe.
     * Los adelantos mantienen su límite y months_paid admite hasta 255 períodos.
     *
     * @param  iterable<PawnInterest>  $periods  En orden de generación.
     */
    public function paymentMonthLimit(iterable $periods): int
    {
        $chargeable = 0;
        $pending = 0;
        foreach ($periods as $period) {
            if ($period->pawn_payment_id !== null) {
                continue;
            }
            if (Money::cents($period->interest_amount) > 0 && ++$chargeable > 24) {
                break;
            }
            $pending++;
        }

        return min(255, max(24, $pending));
    }

    /** Actualiza la ficha y la tarea diaria bajo el mismo bloqueo que los cobros. */
    public function refresh(Pawn $pawn): Pawn
    {
        return DB::transaction(function () use ($pawn): Pawn {
            $current = Pawn::lockForUpdate()->findOrFail($pawn->id);
            $this->generate($current);

            return $current;
        });
    }

    /** Requiere un contrato nuevo o bloqueado dentro de una transacción. */
    public function generate(Pawn $pawn, int $advanceThrough = 0): void
    {
        if ($pawn->status === PawnStatus::Pending) {
            return;
        }

        $last = (int) $pawn->interests()->max('period_number');
        if ($last === 0 && $this->covered($pawn) > 0) {
            $last = $this->importPayments($pawn);
        }

        $date = match ($pawn->status) {
            PawnStatus::Active => CarbonImmutable::today(),
            PawnStatus::Forfeited => $pawn->forfeited_at?->toImmutable(),
            PawnStatus::Redeemed => null,
        };
        $through = max($advanceThrough, $date ? $this->started($pawn, $date) : 0);
        for ($period = $last + 1; $period <= $through; $period++) {
            $this->record($pawn, $period, Money::cents($pawn->principal_balance), $this->monthlyCents($pawn));
        }
    }

    /** Recupera los importes históricos desde los recibos, sin generar movimientos de caja. */
    private function importPayments(Pawn $pawn): int
    {
        $period = 0;
        $balance = Money::cents($pawn->principal);
        foreach ($pawn->payments()->reorder('id')->without('publicCode')->get() as $payment) {
            $months = $payment->months_paid;
            $total = Money::cents($payment->interest_amount);
            for ($i = 0; $i < $months; $i++) {
                $amount = intdiv($total, $months) + (int) ($i < $total % $months);
                $this->record($pawn, ++$period, $balance, $amount, $payment);
            }
            $balance -= Money::cents($payment->principal_amount);
        }

        if ($period !== $this->covered($pawn)) {
            throw new LogicException("Revisar los meses pagados de {$pawn->number}.");
        }

        if ($pawn->status === PawnStatus::Active) {
            $pawn->update([
                'interest_paid_until' => $this->cutoff($pawn, $period),
                'due_date' => max($pawn->due_date, $this->cutoff($pawn, $period + 1)),
            ]);
        }

        return $period;
    }

    private function record(Pawn $pawn, int $period, int $balance, int $interest, ?PawnPayment $payment = null): void
    {
        $pawn->interests()->create([
            'period_number' => $period,
            'start_date' => $this->cutoff($pawn, $period - 1)->addDay(),
            'end_date' => $this->cutoff($pawn, $period),
            'principal_balance' => Money::amount($balance),
            'interest_rate' => $pawn->monthly_interest_rate,
            'interest_amount' => Money::amount($interest),
            'pawn_payment_id' => $payment?->id,
        ]);
    }
}
