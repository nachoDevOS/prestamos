<?php

namespace Tests\Feature\Lending;

use App\Enums\CashMovementType;
use App\Enums\LateFeeType;
use App\Enums\LoanStatus;
use App\Enums\PaymentFrequency;
use App\Enums\PaymentMethod;
use App\Enums\VisitResult;
use App\Models\CollectionRoute;
use App\Models\Customer;
use App\Models\Holiday;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\LoanProduct;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\LoanCalculator;
use App\Services\LoanService;
use App\Services\SettlementService;
use App\Support\PermissionCatalog;
use App\Support\Weekdays;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * Lógica de dinero de los préstamos: cronograma, cobros, mora, anulación, rendición y renovación.
 * Correr solo estas: php artisan test --filter=LoanServiceTest
 */
class LoanServiceTest extends TestCase
{
    use RefreshDatabase;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        // Lunes 7 de diciembre de 2026
        $this->travelTo(CarbonImmutable::parse('2026-12-07 09:00'));
        $this->cashier = User::factory()->withRole('Cajero')->create();
        $this->actingAs($this->cashier);
    }

    private function service(): LoanService
    {
        return app(LoanService::class);
    }

    /** Préstamo de 1000 al 20 % en 24 cuotas diarias, ya desembolsado desde una caja con 5000. */
    private function activeLoan(?LoanProduct $product = null, string $principal = '1000'): Loan
    {
        $register = app(CashRegisterService::class)->openFor($this->cashier) ?? app(CashRegisterService::class)->open($this->cashier, 500000);
        $loan = $this->service()->request(Customer::factory()->create(), $product ?? LoanProduct::factory()->create(), [
            'principal' => $principal,
            'installments' => 24,
            'collection_route_id' => CollectionRoute::factory()->create()->id,
        ]);
        $this->service()->approve($loan, $this->cashier);

        return $this->service()->disburse($loan, $register, $this->cashier);
    }

    public function test_installments_are_split_in_whole_bolivianos()
    {
        $amounts = app(LoanCalculator::class)->split(115000, 24);

        $this->assertSame(115000, array_sum($amounts));
        $this->assertSame([4800, 4700], array_values(array_unique($amounts)));
        $this->assertCount(22, array_filter($amounts, fn (int $a) => $a === 4800));
    }

    public function test_due_dates_skip_sundays_and_holidays()
    {
        Holiday::create(['date' => '2026-12-09', 'name' => 'Feriado de prueba']);

        // Desde el viernes 4: sábado 5, (domingo 6 se salta) lunes 7, martes 8, (miércoles 9 feriado) jueves 10
        $dates = app(LoanCalculator::class)->dueDates(CarbonImmutable::parse('2026-12-04'), 4, PaymentFrequency::Daily, [1, 2, 3, 4, 5, 6], true);

        $this->assertSame(['2026-12-05', '2026-12-07', '2026-12-08', '2026-12-10'], $dates);
    }

    public function test_the_amounts_are_calculated_on_the_server_from_the_product()
    {
        $loan = $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(), ['principal' => '1000', 'installments' => 24]);

        $this->assertSame(LoanStatus::Requested, $loan->status);
        $this->assertSame('200.00', $loan->interest_amount);
        $this->assertSame('1200.00', $loan->total_amount);
        $this->assertSame('50.00', $loan->installment_amount);
        $this->assertMatchesRegularExpression('/^PD-\d{6}$/', $loan->number);
    }

    public function test_interest_and_term_can_differ_from_the_suggested_ones()
    {
        $loan = $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(), ['principal' => '1000', 'installments' => 90, 'interest_rate' => '30']);

        $this->assertSame('30.00', $loan->interest_rate);
        $this->assertSame(90, $loan->installments_count);
        $this->assertSame('300.00', $loan->interest_amount);
        $this->assertSame('1300.00', $loan->total_amount);
    }

    public function test_due_dates_fall_only_on_the_chosen_collection_weekdays()
    {
        // Solo lunes, miércoles y viernes. Desde el viernes 4: lunes 7, miércoles 9, viernes 11, lunes 14
        $dates = app(LoanCalculator::class)->dueDates(CarbonImmutable::parse('2026-12-04'), 4, PaymentFrequency::Daily, [1, 3, 5], false);

        $this->assertSame(['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14'], $dates);
    }

    public function test_a_loan_keeps_its_own_collection_weekdays()
    {
        $loan = $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(), [
            'principal' => '1000', 'installments' => 12, 'collection_weekdays' => ['5', 1, 3, 1],
        ]);
        $this->assertSame([1, 3, 5], $loan->collection_weekdays);

        $default = $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(['collection_weekdays' => [1, 2, 3, 4, 5]]), [
            'principal' => '1000', 'installments' => 12,
        ]);
        $this->assertSame([1, 2, 3, 4, 5], $default->collection_weekdays);
        $this->assertSame('Lun a Vie', Weekdays::label($default->collection_weekdays));
    }

    public function test_the_suggested_term_in_collection_days_converts_to_each_frequency()
    {
        $type = LoanProduct::factory()->make(['default_term_days' => 24, 'collection_weekdays' => [1, 2, 3, 4, 5, 6]]);

        $this->assertSame(24, $type->suggestedInstallments(PaymentFrequency::Daily));
        $this->assertSame(4, $type->suggestedInstallments(PaymentFrequency::Weekly));
        $this->assertSame(2, $type->suggestedInstallments(PaymentFrequency::Biweekly));
        $this->assertSame(1, $type->suggestedInstallments(PaymentFrequency::Monthly));
    }

    public function test_the_loan_type_form_saves_without_a_frequency()
    {
        $admin = User::factory()->withRole(PermissionCatalog::superAdmin())->create();

        $this->actingAs($admin)->post(route('admin.loan-products.store'), [
            'name' => 'Comerciante', 'interest_rate' => 20, 'min_amount' => 100,
            'default_term_days' => 24,
            'late_fee_type' => 'fixed', 'late_fee_value' => 2, 'grace_days' => 1, 'collection_weekdays' => [1, 3, 5],
        ])->assertSessionHasNoErrors();

        $type = LoanProduct::where('name', 'Comerciante')->sole();
        $this->assertSame(24, $type->default_term_days);
        $this->assertSame([1, 3, 5], $type->collection_weekdays);
    }

    public function test_an_amount_outside_the_loan_type_limits_is_rejected()
    {
        $this->expectException(ValidationException::class);

        $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(['max_amount' => 5000]), ['principal' => '6000', 'installments' => 24]);
    }

    public function test_disbursing_creates_the_schedule_and_takes_the_money_from_the_cash_register()
    {
        $loan = $this->activeLoan();
        $register = app(CashRegisterService::class)->openFor($this->cashier);

        $this->assertSame(LoanStatus::Active, $loan->status);
        $this->assertCount(24, $loan->installments);
        $this->assertSame('2026-12-08', $loan->first_due_date->toDateString());
        $this->assertSame(400000, $register->balanceCents());
    }

    public function test_a_payment_covers_installments_from_the_oldest_and_enters_the_cash_register()
    {
        $loan = $this->activeLoan();
        $register = app(CashRegisterService::class)->openFor($this->cashier);

        $payment = $this->service()->pay($loan, 12000, PaymentMethod::Cash, $this->cashier, $register, LoanPayment::CHANNEL_OFFICE);

        $installments = $loan->installments()->get();
        $this->assertNotNull($installments[0]->paid_at);
        $this->assertNotNull($installments[1]->paid_at);
        $this->assertSame('20.00', $installments[2]->paid_amount);
        $this->assertSame('120.00', $loan->fresh()->paid_amount);
        $this->assertSame(412000, $register->balanceCents());
        $this->assertDatabaseHas('cash_movements', ['source_id' => $payment->id, 'type' => CashMovementType::LoanPayment->value, 'amount' => '120.00']);
    }

    public function test_paying_the_whole_debt_closes_the_loan()
    {
        $loan = $this->activeLoan();
        $register = app(CashRegisterService::class)->openFor($this->cashier);

        $this->service()->pay($loan, 120000, PaymentMethod::Qr, $this->cashier, $register, LoanPayment::CHANNEL_OFFICE);

        $this->assertSame(LoanStatus::Paid, $loan->fresh()->status);
        // Por QR no entra efectivo a la caja
        $this->assertSame(400000, $register->balanceCents());
    }

    public function test_a_payment_above_the_debt_is_rejected()
    {
        $loan = $this->activeLoan();

        $this->expectException(ValidationException::class);
        $this->service()->pay($loan, 130000, PaymentMethod::Cash, $this->cashier, app(CashRegisterService::class)->openFor($this->cashier), LoanPayment::CHANNEL_OFFICE);
    }

    public function test_late_fees_start_after_the_grace_days_and_are_paid_first()
    {
        $loan = $this->activeLoan();

        // Primera cuota vence el martes 8. El viernes 11: 3 días de atraso − 1 de gracia = 2 días × Bs 2 = Bs 4
        $this->travelTo(CarbonImmutable::parse('2026-12-11 10:00'));
        $payment = $this->service()->pay($loan, 5400, PaymentMethod::Cash, $this->cashier, app(CashRegisterService::class)->openFor($this->cashier), LoanPayment::CHANNEL_OFFICE);

        $first = $loan->installments()->first();
        $this->assertSame('4.00', $first->late_fee);
        $this->assertSame('4.00', $first->late_fee_paid);
        $this->assertSame('50.00', $first->paid_amount);
        $this->assertSame('4.00', $payment->fresh()->applied_late_fees);
    }

    public function test_a_loan_type_without_late_fee_never_charges_it()
    {
        $loan = $this->activeLoan(LoanProduct::factory()->withoutLateFee()->create());

        // Diez días después del primer vencimiento: la cuota figura vencida, pero sin recargo
        $this->travelTo(CarbonImmutable::parse('2026-12-18 10:00'));
        $this->service()->refreshLateFees($loan, CarbonImmutable::today());

        $this->assertSame(LateFeeType::None, $loan->late_fee_type);
        $this->assertSame('0.00', $loan->installments()->first()->late_fee);
        $this->assertSame('0.00', $this->service()->summary($loan)['late_fee_pending']);
        $this->assertGreaterThan(0, $this->service()->summary($loan)['overdue_installments']);
    }

    public function test_the_loan_type_form_saves_without_late_fee_in_zero()
    {
        $admin = User::factory()->withRole(PermissionCatalog::superAdmin())->create();

        $this->actingAs($admin)->post(route('admin.loan-products.store'), [
            'name' => 'Sin recargo', 'interest_rate' => 20, 'min_amount' => 100, 'default_term_days' => 24,
            'late_fee_type' => 'none', 'late_fee_value' => 5, 'grace_days' => 3, 'collection_weekdays' => [1, 2, 3, 4, 5, 6],
        ])->assertSessionHasNoErrors();

        $type = LoanProduct::where('name', 'Sin recargo')->sole();
        $this->assertSame(LateFeeType::None, $type->late_fee_type);
        $this->assertSame('0.00', $type->late_fee_value);
        $this->assertSame(0, $type->grace_days);
    }

    public function test_voiding_a_payment_restores_the_installments_and_takes_the_money_out()
    {
        $loan = $this->activeLoan();
        $register = app(CashRegisterService::class)->openFor($this->cashier);
        $payment = $this->service()->pay($loan, 120000, PaymentMethod::Cash, $this->cashier, $register, LoanPayment::CHANNEL_OFFICE);

        $this->service()->void($payment, 'Error de registro', $this->cashier, $register);

        $loan->refresh();
        $this->assertSame(LoanStatus::Active, $loan->status);
        $this->assertSame('0.00', $loan->paid_amount);
        $this->assertNotNull($payment->fresh()->voided_at);
        $this->assertSame(400000, $register->balanceCents());
        $this->assertSoftDeleted('loan_payment_allocations', ['loan_payment_id' => $payment->id]);
    }

    public function test_field_payments_wait_in_the_collector_hand_until_the_settlement()
    {
        $loan = $this->activeLoan();
        $collector = User::factory()->withRole('Cobrador')->create();
        $loan->customer->update(['latitude' => -14.8333, 'longitude' => -64.9]);

        $payment = $this->service()->pay($loan, 5000, PaymentMethod::Cash, $collector, null, LoanPayment::CHANNEL_FIELD, ['latitude' => -14.8343, 'longitude' => -64.9]);
        $this->service()->pay($loan, 5000, PaymentMethod::Qr, $collector, null, LoanPayment::CHANNEL_FIELD);

        $this->assertNull($payment->cash_register_id);
        $this->assertEqualsWithDelta(111, $payment->distance_meters, 2);
        $this->assertDatabaseHas('collection_visits', ['loan_payment_id' => $payment->id, 'result' => VisitResult::Paid->value]);

        $register = app(CashRegisterService::class)->openFor($this->cashier);
        $settlement = app(SettlementService::class)->settle($collector, $register, 4800, 'Faltan 2 Bs');

        $this->assertSame('50.00', $settlement->expected_cash);
        $this->assertSame('50.00', $settlement->non_cash_amount);
        $this->assertSame('-2.00', $settlement->difference);
        $this->assertSame(404800, $register->balanceCents());
        $this->assertSame(0, LoanPayment::pendingSettlement()->count());
    }

    public function test_a_renewal_pays_off_the_previous_loan_and_disburses_only_the_difference()
    {
        $previous = $this->activeLoan();
        $register = app(CashRegisterService::class)->openFor($this->cashier);
        $this->service()->pay($previous, 60000, PaymentMethod::Cash, $this->cashier, $register, LoanPayment::CHANNEL_OFFICE);

        $renewal = $this->service()->request($previous->customer, LoanProduct::factory()->create(), [
            'principal' => '2000', 'installments' => 24, 'previous_loan_id' => $previous->id,
        ]);
        $this->service()->approve($renewal, $this->cashier);
        $this->service()->disburse($renewal, $register, $this->cashier);

        // Saldo anterior 600 → se entregan 2000 − 600 = 1400
        $this->assertSame(LoanStatus::Paid, $previous->fresh()->status);
        $this->assertSame(400000 + 60000 - 140000, $register->balanceCents());
        $this->assertDatabaseHas('loan_payments', ['loan_id' => $previous->id, 'method' => PaymentMethod::Renewal->value, 'amount' => '600.00']);
    }

    public function test_the_disbursement_needs_enough_money_in_the_cash_register()
    {
        $register = app(CashRegisterService::class)->open($this->cashier, 50000);
        $loan = $this->service()->request(Customer::factory()->create(), LoanProduct::factory()->create(), ['principal' => '1000', 'installments' => 24]);
        $this->service()->approve($loan, $this->cashier);

        try {
            $this->service()->disburse($loan, $register, $this->cashier);
            $this->fail('Debió rechazar el desembolso por saldo insuficiente.');
        } catch (ValidationException) {
            $this->assertSame(LoanStatus::Approved, $loan->fresh()->status);
            $this->assertSame(0, $loan->installments()->count());
        }
    }
}
