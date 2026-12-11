<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Models\CashRegister;
use App\Models\CollectorSettlement;
use App\Models\LoanPayment;
use App\Models\Sequence;
use App\Models\User;
use App\Support\Money;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * RENDICIÓN DEL COBRADOR: lo que cobró en la calle (y tiene en la mano) entra a una caja.
 * Esperado = cobros en efectivo pendientes. Entregado = lo que cuenta el cajero. La diferencia queda registrada.
 */
class SettlementService
{
    public function __construct(private CashRegisterService $cash) {}

    /**
     * Totales pendientes de rendir de un cobrador.
     *
     * @return array{payments_count: int, expected_cash: int, non_cash: int}
     */
    public function pendingFor(User $collector): array
    {
        $payments = LoanPayment::pendingSettlement()->where('collector_id', $collector->id)->get(['amount', 'method']);

        return [
            'payments_count' => $payments->count(),
            'expected_cash' => $payments->filter(fn (LoanPayment $p) => $p->method->isCash())->sum(fn (LoanPayment $p) => Money::cents($p->amount)),
            'non_cash' => $payments->reject(fn (LoanPayment $p) => $p->method->isCash())->sum(fn (LoanPayment $p) => Money::cents($p->amount)),
        ];
    }

    public function settle(User $collector, CashRegister $register, int $deliveredCents, ?string $notes): CollectorSettlement
    {
        return DB::transaction(function () use ($collector, $register, $deliveredCents, $notes) {
            $payments = LoanPayment::pendingSettlement()->where('collector_id', $collector->id)->lockForUpdate()->get();
            if ($payments->isEmpty()) {
                throw ValidationException::withMessages(['collector_id' => "{$collector->name} no tiene cobros pendientes de rendir."]);
            }

            $expected = $payments->filter(fn (LoanPayment $p) => $p->method->isCash())->sum(fn (LoanPayment $p) => Money::cents($p->amount));
            $nonCash = $payments->reject(fn (LoanPayment $p) => $p->method->isCash())->sum(fn (LoanPayment $p) => Money::cents($p->amount));

            $settlement = CollectorSettlement::create([
                'number' => Sequence::next('settlement', 'RD'),
                'collector_id' => $collector->id,
                'cash_register_id' => $register->id,
                'payments_count' => $payments->count(),
                'expected_cash' => Money::amount($expected),
                'non_cash_amount' => Money::amount($nonCash),
                'delivered_cash' => Money::amount($deliveredCents),
                'difference' => Money::amount($deliveredCents - $expected),
                'settled_at' => now(),
                'notes' => $notes,
            ]);

            $payments->each(fn (LoanPayment $payment) => $payment->update(['collector_settlement_id' => $settlement->id]));

            if ($deliveredCents > 0) {
                $this->cash->record($register, CashMovementType::CollectorSettlement, $deliveredCents, "Rendición {$settlement->number} · {$collector->name}", $settlement);
            }

            return $settlement;
        });
    }
}
