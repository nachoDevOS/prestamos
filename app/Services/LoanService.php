<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Enums\LateFeeType;
use App\Enums\LoanStatus;
use App\Enums\PaymentFrequency;
use App\Enums\PaymentMethod;
use App\Enums\VisitResult;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\Loan;
use App\Models\LoanInstallment;
use App\Models\LoanPayment;
use App\Models\LoanProduct;
use App\Models\Sequence;
use App\Models\User;
use App\Support\Geo;
use App\Support\Money;
use App\Support\Weekdays;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * PRÉSTAMOS: todo lo que cambia el estado o el dinero de un préstamo pasa por aquí.
 *
 *   request()   solicitud con las condiciones del producto (copiadas al préstamo)
 *   approve() / reject() / cancel()
 *   disburse()  entrega el dinero desde la caja y genera el cronograma (si es renovación, cancela el préstamo anterior)
 *   pay()       cobro: primero la mora, luego la cuota, de la más antigua a la más nueva
 *   void()      anula un cobro: los montos vuelven a las cuotas y, si entró a caja, sale de nuevo
 *   refreshLateFees()  recalcula la mora de las cuotas vencidas (lo corre a diario loans:late-fees)
 */
class LoanService
{
    public function __construct(
        private LoanCalculator $calculator,
        private CashRegisterService $cash,
    ) {}

    /**
     * Registra la solicitud. Los montos se calculan en el servidor: nunca se confía en lo que manda el navegador.
     *
     * Frecuencia y días de cobro se eligen en cada préstamo (si no vienen: diario y los días del tipo). El tipo solo SUGIERE interés y plazo.
     *
     * @param  array{principal: string|float, installments: int, interest_rate?: string|float|null, frequency?: PaymentFrequency|string|null, collection_weekdays?: array<int, int|string>|null, collection_route_id?: ?int, guarantor_id?: ?int, previous_loan_id?: ?int, notes?: ?string}  $data
     */
    public function request(Customer $customer, LoanProduct $product, array $data): Loan
    {
        $principal = Money::cents($data['principal']);
        $installments = (int) $data['installments'];
        $interestRate = isset($data['interest_rate']) && $data['interest_rate'] !== '' ? round((float) $data['interest_rate'], 2) : (float) $product->interest_rate;
        $frequency = $data['frequency'] ?? PaymentFrequency::Daily;
        $frequency = $frequency instanceof PaymentFrequency ? $frequency : PaymentFrequency::from($frequency);
        $weekdays = Weekdays::normalize($data['collection_weekdays'] ?? $product->collection_weekdays);
        $this->assertValidTerms($product, $principal, $installments, $interestRate);

        if (! empty($data['previous_loan_id'])) {
            $previous = Loan::findOrFail($data['previous_loan_id']);
            if ($previous->customer_id !== $customer->id || $previous->status !== LoanStatus::Active) {
                throw ValidationException::withMessages(['previous_loan_id' => 'Solo se puede renovar un préstamo vigente del mismo cliente.']);
            }
        }

        $quote = $this->calculator->quote($principal, $interestRate, $installments, $frequency, CarbonImmutable::today(), $weekdays, $product->skip_holidays);

        return Loan::create([
            'number' => Sequence::next('loan', 'PD'),
            'customer_id' => $customer->id,
            'guarantor_id' => $data['guarantor_id'] ?? null,
            'loan_product_id' => $product->id,
            'collection_route_id' => $data['collection_route_id'] ?? null,
            'previous_loan_id' => $data['previous_loan_id'] ?? null,
            'frequency' => $frequency,
            'principal' => Money::amount($principal),
            'interest_rate' => $interestRate,
            'interest_amount' => Money::amount($quote['interest']),
            'total_amount' => Money::amount($quote['total']),
            'installments_count' => $installments,
            'installment_amount' => Money::amount($quote['installment']),
            'collection_weekdays' => $weekdays,
            'skip_holidays' => $product->skip_holidays,
            'late_fee_type' => $product->late_fee_type,
            'late_fee_value' => $product->late_fee_value,
            'grace_days' => $product->grace_days,
            'status' => LoanStatus::Requested,
            'loan_date' => $data['loan_date'] ?? null,
            'notes' => $data['notes'] ?? null,
        ]);
    }

    public function approve(Loan $loan, User $by): Loan
    {
        $this->assertStatus($loan, [LoanStatus::Requested], 'aprobar');
        $loan->update(['status' => LoanStatus::Approved, 'approved_at' => now(), 'approvedUser_id' => $by->id]);

        return $loan;
    }

    public function reject(Loan $loan, string $reason, User $by): Loan
    {
        $this->assertStatus($loan, [LoanStatus::Requested, LoanStatus::Approved], 'rechazar');
        $loan->update(['status' => LoanStatus::Rejected, 'rejection_reason' => $reason, 'approvedUser_id' => $by->id, 'approved_at' => now()]);

        return $loan;
    }

    public function cancel(Loan $loan, string $reason): Loan
    {
        $this->assertStatus($loan, [LoanStatus::Requested, LoanStatus::Approved], 'anular');
        $loan->update(['status' => LoanStatus::Cancelled, 'cancelled_at' => now(), 'cancel_reason' => $reason]);

        return $loan;
    }

    /**
     * Entrega el dinero y genera el cronograma desde la fecha de desembolso.
     * Renovación: el saldo del préstamo anterior se descuenta del capital y se da por pagado.
     */
    public function disburse(Loan $loan, CashRegister $register, User $by, ?CarbonImmutable $date = null): Loan
    {
        $date ??= CarbonImmutable::today();

        return DB::transaction(function () use ($loan, $register, $by, $date) {
            $loan = Loan::lockForUpdate()->findOrFail($loan->id);
            $this->assertStatus($loan, [LoanStatus::Approved], 'desembolsar');

            $netCents = Money::cents($loan->principal);
            $previous = $loan->previous_loan_id ? Loan::lockForUpdate()->find($loan->previous_loan_id) : null;
            $payoff = 0;

            if ($previous) {
                if ($previous->status !== LoanStatus::Active) {
                    throw ValidationException::withMessages(['loan' => "El préstamo {$previous->number} que se renueva ya no está vigente."]);
                }
                $this->refreshLateFees($previous, $date);
                $payoff = $this->outstandingCents($previous);
                $netCents -= $payoff;
                if ($netCents <= 0) {
                    throw ValidationException::withMessages(['loan' => 'El capital del préstamo nuevo no alcanza para cancelar el saldo del anterior ('.Money::format($payoff).').']);
                }
            }

            // Las cuotas se cuentan desde la fecha del préstamo elegida en la solicitud; sin ella, desde hoy.
            // La caja registra la salida igual en el día real del desembolso.
            $quote = $this->calculator->quote(
                Money::cents($loan->principal), (float) $loan->interest_rate, $loan->installments_count,
                $loan->frequency, $loan->loan_date?->toImmutable() ?? $date, Weekdays::normalize($loan->collection_weekdays), $loan->skip_holidays,
            );

            foreach ($quote['schedule'] as $row) {
                $loan->installments()->create([
                    'number' => $row['number'],
                    'due_date' => $row['due_date'],
                    'amount' => Money::amount($row['amount']),
                ]);
            }

            $loan->update([
                'status' => LoanStatus::Active,
                'disbursed_at' => $date->setTimeFrom(now()),
                'disbursedUser_id' => $by->id,
                'disbursement_cash_register_id' => $register->id,
                'first_due_date' => $quote['schedule'][0]['due_date'],
                'last_due_date' => end($quote['schedule'])['due_date'],
            ]);

            if ($previous && $payoff > 0) {
                $this->pay($previous, $payoff, PaymentMethod::Renewal, $by, null, LoanPayment::CHANNEL_OFFICE, notes: "Cancelado con la renovación {$loan->number}");
            }

            $this->cash->record($register, CashMovementType::LoanDisbursement, $netCents, "Desembolso {$loan->number} · {$loan->customer->full_name}", $loan);

            return $loan->refresh();
        });
    }

    /**
     * Registra un cobro.
     *
     * @param  array{latitude?: ?float, longitude?: ?float, accuracy?: ?float}|null  $gps
     */
    public function pay(
        Loan $loan,
        int $amountCents,
        PaymentMethod $method,
        User $collector,
        ?CashRegister $register,
        string $channel,
        ?array $gps = null,
        ?string $notes = null,
    ): LoanPayment {
        if ($amountCents <= 0) {
            throw ValidationException::withMessages(['amount' => 'El monto debe ser mayor a cero.']);
        }
        if ($channel === LoanPayment::CHANNEL_OFFICE && $method->isCash() && ! $register) {
            throw ValidationException::withMessages(['cash_register' => 'Para cobrar en efectivo en oficina necesitas una caja abierta.']);
        }

        return DB::transaction(function () use ($loan, $amountCents, $method, $collector, $register, $channel, $gps, $notes) {
            $loan = Loan::lockForUpdate()->findOrFail($loan->id);
            $this->assertStatus($loan, [LoanStatus::Active], 'cobrar');
            $this->refreshLateFees($loan, CarbonImmutable::today());

            $outstanding = $this->outstandingCents($loan);
            if ($amountCents > $outstanding) {
                throw ValidationException::withMessages(['amount' => 'El monto supera la deuda total ('.Money::format($outstanding).').']);
            }

            $distance = null;
            if (isset($gps['latitude'], $gps['longitude'])) {
                $distance = Geo::nearest((float) $gps['latitude'], (float) $gps['longitude'], $loan->customer->mapPoints());
            }

            $payment = $loan->payments()->create([
                'number' => Sequence::next('loan_payment', 'RC'),
                'collector_id' => $collector->id,
                // Efectivo en oficina entra a caja; en la calle queda en mano del cobrador hasta su rendición
                'cash_register_id' => $channel === LoanPayment::CHANNEL_OFFICE && $method->isCash() ? $register?->id : null,
                'channel' => $channel,
                'method' => $method,
                'amount' => Money::amount($amountCents),
                'paid_at' => now(),
                'latitude' => $gps['latitude'] ?? null,
                'longitude' => $gps['longitude'] ?? null,
                'accuracy' => $gps['accuracy'] ?? null,
                'distance_meters' => $distance,
                'notes' => $notes,
            ]);

            [$toInstallments, $toLateFees] = $this->allocate($loan, $payment, $amountCents);
            $payment->update(['applied_installments' => Money::amount($toInstallments), 'applied_late_fees' => Money::amount($toLateFees)]);
            $this->syncTotals($loan);

            if ($payment->cash_register_id) {
                $this->cash->record($register, CashMovementType::LoanPayment, $amountCents, "Cobro {$payment->number} · {$loan->number}", $payment);
            }

            if ($channel === LoanPayment::CHANNEL_FIELD) {
                $loan->visits()->create([
                    'collector_id' => $collector->id,
                    'loan_payment_id' => $payment->id,
                    'result' => VisitResult::Paid,
                    'latitude' => $payment->latitude,
                    'longitude' => $payment->longitude,
                    'accuracy' => $payment->accuracy,
                    'distance_meters' => $distance,
                    'visited_at' => $payment->paid_at,
                ]);
            }

            return $payment;
        });
    }

    /**
     * Anula un cobro. Si ya se rindió en caja no se puede: primero hay que revisar la rendición.
     */
    public function void(LoanPayment $payment, string $reason, User $by, ?CashRegister $register): LoanPayment
    {
        return DB::transaction(function () use ($payment, $reason, $by, $register) {
            $payment = LoanPayment::lockForUpdate()->findOrFail($payment->id);
            $loan = Loan::lockForUpdate()->findOrFail($payment->loan_id);

            if ($payment->isVoided()) {
                throw ValidationException::withMessages(['payment' => 'El cobro ya está anulado.']);
            }
            if ($payment->collector_settlement_id) {
                throw ValidationException::withMessages(['payment' => 'El cobro ya se rindió en caja: no se puede anular.']);
            }
            if ($payment->method === PaymentMethod::Renewal) {
                throw ValidationException::withMessages(['payment' => 'El pago por renovación no se anula.']);
            }

            foreach ($payment->allocations as $allocation) {
                $installment = LoanInstallment::lockForUpdate()->find($allocation->loan_installment_id);
                $installment->update([
                    'paid_amount' => Money::amount(Money::cents($installment->paid_amount) - Money::cents($allocation->amount)),
                    'late_fee_paid' => Money::amount(Money::cents($installment->late_fee_paid) - Money::cents($allocation->late_fee)),
                    'paid_at' => null,
                ]);
                $allocation->delete();
            }

            $payment->update(['voided_at' => now(), 'voidUser_id' => $by->id, 'void_reason' => $reason]);

            if ($loan->status === LoanStatus::Paid) {
                $loan->update(['status' => LoanStatus::Active, 'paid_at' => null]);
            }
            $this->syncTotals($loan);

            // Si el dinero había entrado a caja, sale de la caja del que anula
            if ($payment->cash_register_id) {
                $register ??= $this->cash->requireOpenFor($by);
                $this->cash->record($register, CashMovementType::LoanPaymentVoid, Money::cents($payment->amount), "Anulación {$payment->number} · {$reason}", $payment);
            }

            return $payment;
        });
    }

    /**
     * Mora de cada cuota vencida y sin pagar: por cada día de atraso pasados los días de gracia.
     * Tope: el monto de la cuota (la mora nunca supera a la cuota). Nunca baja de lo ya pagado.
     * Los préstamos "Sin mora" no generan recargo: sus cuotas atrasadas solo cuentan como vencidas.
     */
    public function refreshLateFees(Loan $loan, CarbonImmutable $today): void
    {
        $value = Money::cents($loan->late_fee_value);
        if ($loan->late_fee_type === LateFeeType::None || $value <= 0 || $loan->status !== LoanStatus::Active) {
            return;
        }

        $loan->installments()->unpaid()->whereDate('due_date', '<', $today)->get()
            ->each(function (LoanInstallment $installment) use ($loan, $today, $value) {
                $daysLate = (int) CarbonImmutable::parse($installment->due_date)->diffInDays($today) - $loan->grace_days;
                if ($daysLate <= 0) {
                    return;
                }

                $amount = Money::cents($installment->amount);
                $fee = $loan->late_fee_type === LateFeeType::Fixed
                    ? $value * $daysLate
                    : (int) round($amount * ($value / 100) / 100 * $daysLate);
                $fee = max(min($fee, $amount), Money::cents($installment->late_fee_paid));

                if ($fee !== Money::cents($installment->late_fee)) {
                    $installment->update(['late_fee' => Money::amount($fee)]);
                }
            });
    }

    /** Deuda total en centavos: cuotas pendientes + mora pendiente. */
    public function outstandingCents(Loan $loan): int
    {
        return $loan->installments()->get()->sum(fn (LoanInstallment $i) => $i->pendingCents() + $i->pendingLateFeeCents());
    }

    /**
     * Resumen para pantallas: deuda, mora, cuotas vencidas, días de atraso y lo que toca pagar hoy.
     *
     * @return array{balance: string, late_fee_pending: string, outstanding: string, overdue_installments: int, overdue_amount: string, days_late: int, due_today: string, next_due_date: ?string, progress: int}
     */
    public function summary(Loan $loan): array
    {
        $installments = $loan->relationLoaded('installments') ? $loan->installments : $loan->installments()->get();
        $today = today()->toDateString();
        $unpaid = $installments->filter(fn (LoanInstallment $i) => $i->pendingCents() > 0);
        $overdue = $unpaid->filter(fn (LoanInstallment $i) => $i->due_date->toDateString() < $today);
        $lateFees = $installments->sum(fn (LoanInstallment $i) => $i->pendingLateFeeCents());
        $total = Money::cents($loan->total_amount);

        return [
            'balance' => Money::amount($loan->balanceCents()),
            'late_fee_pending' => Money::amount($lateFees),
            'outstanding' => Money::amount($loan->balanceCents() + $lateFees),
            'overdue_installments' => $overdue->count(),
            'overdue_amount' => Money::amount($overdue->sum(fn (LoanInstallment $i) => $i->pendingCents())),
            'days_late' => $overdue->isEmpty() ? 0 : (int) $overdue->first()->due_date->diffInDays(today()),
            // Lo que el cliente debería pagar hoy para quedar al día: vencido + la cuota de hoy + mora
            'due_today' => Money::amount($unpaid->filter(fn (LoanInstallment $i) => $i->due_date->toDateString() <= $today)->sum(fn (LoanInstallment $i) => $i->pendingCents()) + $lateFees),
            'next_due_date' => $unpaid->first()?->due_date->toDateString(),
            'progress' => $total > 0 ? (int) floor(Money::cents($loan->paid_amount) * 100 / $total) : 0,
        ];
    }

    /**
     * Reparte el cobro: por cada cuota (de la más antigua), primero su mora y luego la cuota.
     *
     * @return array{0: int, 1: int} [aplicado a cuotas, aplicado a mora]
     */
    private function allocate(Loan $loan, LoanPayment $payment, int $amountCents): array
    {
        $remaining = $amountCents;
        $toInstallments = 0;
        $toLateFees = 0;

        $installments = $loan->installments()->lockForUpdate()->get()
            ->filter(fn (LoanInstallment $i) => $i->pendingCents() > 0 || $i->pendingLateFeeCents() > 0);

        foreach ($installments as $installment) {
            if ($remaining <= 0) {
                break;
            }

            $fee = min($remaining, $installment->pendingLateFeeCents());
            $remaining -= $fee;
            $amount = min($remaining, $installment->pendingCents());
            $remaining -= $amount;

            if ($fee + $amount === 0) {
                continue;
            }

            $payment->allocations()->create([
                'loan_installment_id' => $installment->id,
                'amount' => Money::amount($amount),
                'late_fee' => Money::amount($fee),
            ]);

            $paid = Money::cents($installment->paid_amount) + $amount;
            $installment->update([
                'paid_amount' => Money::amount($paid),
                'late_fee_paid' => Money::amount(Money::cents($installment->late_fee_paid) + $fee),
                'paid_at' => $paid >= Money::cents($installment->amount) ? now() : null,
            ]);

            $toInstallments += $amount;
            $toLateFees += $fee;
        }

        return [$toInstallments, $toLateFees];
    }

    /** Recalcula los totales del préstamo desde sus cuotas y lo marca pagado si no queda deuda. */
    private function syncTotals(Loan $loan): void
    {
        $installments = $loan->installments()->get();
        $paid = $installments->sum(fn (LoanInstallment $i) => Money::cents($i->paid_amount));
        $lateFeePaid = $installments->sum(fn (LoanInstallment $i) => Money::cents($i->late_fee_paid));
        $settled = $installments->every(fn (LoanInstallment $i) => $i->pendingCents() === 0 && $i->pendingLateFeeCents() === 0);

        $loan->update([
            'paid_amount' => Money::amount($paid),
            'late_fee_paid' => Money::amount($lateFeePaid),
            'status' => $settled ? LoanStatus::Paid : $loan->status,
            'paid_at' => $settled ? ($loan->paid_at ?? now()) : null,
        ]);
    }

    /**
     * El monto respeta los límites del tipo de préstamo; plazo e interés son libres dentro de valores razonables.
     */
    private function assertValidTerms(LoanProduct $product, int $principal, int $installments, float $interestRate): void
    {
        $errors = [];
        if ($principal < Money::cents($product->min_amount) || ($product->max_amount !== null && $principal > Money::cents($product->max_amount))) {
            $max = $product->max_amount !== null ? ' a '.Money::format(Money::cents($product->max_amount)) : ' en adelante';
            $errors['principal'] = "Para {$product->name} el monto va de ".Money::format(Money::cents($product->min_amount)).$max.'.';
        }
        if ($installments < 1 || $installments > 365) {
            $errors['installments'] = 'El plazo va de 1 a 365 cuotas.';
        }
        if ($interestRate < 0 || $interestRate > 500) {
            $errors['interest_rate'] = 'El interés va de 0% a 500%.';
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }

    /**
     * @param  list<LoanStatus>  $allowed
     */
    private function assertStatus(Loan $loan, array $allowed, string $action): void
    {
        if (! in_array($loan->status, $allowed, true)) {
            throw ValidationException::withMessages(['loan' => "No se puede {$action} un préstamo {$loan->status->label()}."]);
        }
    }
}
