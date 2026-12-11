<?php

namespace App\Services;

use App\Enums\PaymentFrequency;
use App\Models\Holiday;
use App\Support\Weekdays;
use Carbon\CarbonImmutable;

/**
 * CÁLCULO DE UN PRÉSTAMO (interés fijo):
 *   interés = capital × tasa %          total = capital + interés
 *   cuotas  = total repartido en N cuotas. Si el total es en bolivianos enteros, las cuotas también:
 *             1150 en 24 cuotas → 22 cuotas de 48 y 2 de 47 (nunca centavos sueltos que el cobrador no puede dar de cambio).
 *   fechas  = una por período desde el desembolso; si cae en un día que no se cobra (o en feriado) pasa al siguiente día de cobro.
 * Todo en centavos (enteros).
 */
class LoanCalculator
{
    /**
     * @param  list<int>  $weekdays  días de cobro (1 = lunes … 7 = domingo)
     * @return array{principal: int, interest: int, total: int, installment: int, schedule: list<array{number: int, due_date: string, amount: int}>}
     */
    public function quote(
        int $principalCents,
        float $interestRate,
        int $installments,
        PaymentFrequency $frequency,
        CarbonImmutable $startDate,
        array $weekdays = Weekdays::MONDAY_TO_SATURDAY,
        bool $skipHolidays = true,
    ): array {
        $interest = (int) round($principalCents * $interestRate / 100);
        $total = $principalCents + $interest;
        $amounts = $this->split($total, $installments);
        $dates = $this->dueDates($startDate, $installments, $frequency, $weekdays, $skipHolidays);

        $schedule = [];
        foreach ($amounts as $index => $amount) {
            $schedule[] = ['number' => $index + 1, 'due_date' => $dates[$index], 'amount' => $amount];
        }

        return [
            'principal' => $principalCents,
            'interest' => $interest,
            'total' => $total,
            'installment' => $amounts[0] ?? 0,
            'schedule' => $schedule,
        ];
    }

    /**
     * Reparte el total en cuotas lo más parejas posible. Las primeras llevan la unidad sobrante.
     *
     * @return list<int>
     */
    public function split(int $totalCents, int $installments): array
    {
        $unit = $totalCents % 100 === 0 ? 100 : 1;
        $units = intdiv($totalCents, $unit);
        $base = intdiv($units, $installments);
        $extra = $units % $installments;

        return array_map(fn (int $i) => ($base + ($i < $extra ? 1 : 0)) * $unit, range(0, $installments - 1));
    }

    /**
     * Fechas de vencimiento: un período después del desembolso y luego una por período.
     *
     * @param  array<int, int|string>  $weekdays  días de cobro (1 = lunes … 7 = domingo)
     * @return list<string>
     */
    public function dueDates(CarbonImmutable $start, int $installments, PaymentFrequency $frequency, array $weekdays, bool $skipHolidays): array
    {
        $collects = array_flip(Weekdays::normalize($weekdays));

        $holidays = $skipHolidays
            ? Holiday::whereBetween('date', [$start->toDateString(), $start->addDays($installments * 31 + 60)->toDateString()])
                ->pluck('date')->map(fn ($date) => $date->toDateString())->flip()->all()
            : [];

        $dates = [];
        $date = $start;
        for ($i = 0; $i < $installments; $i++) {
            $date = $frequency->next($date);
            while (! isset($collects[$date->dayOfWeekIso]) || isset($holidays[$date->toDateString()])) {
                $date = $date->addDay();
            }
            $dates[] = $date->toDateString();
        }

        return $dates;
    }
}
