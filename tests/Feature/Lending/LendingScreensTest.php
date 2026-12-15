<?php

namespace Tests\Feature\Lending;

use App\Enums\CashMovementType;
use App\Enums\PaymentFrequency;
use App\Models\CollectionRoute;
use App\Models\Customer;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\LoanProduct;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\LoanService;
use App\Support\PermissionCatalog;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * Pantallas de préstamos, caja, cobranza y la app del cobrador: cargan, respetan permisos y guardan el GPS.
 * Correr solo estas: php artisan test --filter=LendingScreensTest
 */
class LendingScreensTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-07 09:00'));
        $this->admin = User::factory()->withRole(PermissionCatalog::superAdmin())->create();
    }

    /** Préstamo vigente de 1000 en 24 cuotas diarias, en la ruta indicada. */
    private function activeLoan(CollectionRoute $route, ?Customer $customer = null): Loan
    {
        $loans = app(LoanService::class);
        $cash = app(CashRegisterService::class);
        $register = $cash->openFor($this->admin) ?? $cash->open($this->admin, 500000);

        $this->actingAs($this->admin);
        $loan = $loans->request($customer ?? Customer::factory()->create(), LoanProduct::factory()->create(), [
            'principal' => '1000',
            'installments' => 24,
            'collection_route_id' => $route->id,
        ]);
        $loans->approve($loan, $this->admin);

        return $loans->disburse($loan, $register, $this->admin);
    }

    public function test_lending_screens_render_with_their_page_components()
    {
        $loan = $this->activeLoan(CollectionRoute::factory()->create());
        $register = app(CashRegisterService::class)->openFor($this->admin);

        $screens = [
            route('dashboard') => 'admin/dashboard',
            route('admin.loans.index') => 'admin/loans/index',
            route('admin.loans.create') => 'admin/loans/create',
            route('admin.loans.show', $loan) => 'admin/loans/show',
            route('admin.pawns.index') => 'admin/pawns/index',
            route('admin.pawns.create') => 'admin/pawns/create',
            route('admin.cash.index') => 'admin/cash/index',
            route('admin.cash.show', $register) => 'admin/cash/show',
            route('admin.settlements.index') => 'admin/settlements/index',
            route('admin.inventory.index') => 'admin/inventory/index',
            route('admin.monitor.index') => 'admin/monitor/index',
            route('admin.routes.index') => 'admin/routes/index',
            route('admin.loan-products.index') => 'admin/catalogs/loan-products',
            route('admin.pawn-categories.index') => 'admin/catalogs/pawn-categories',
            route('admin.configuration.edit') => 'admin/configuration/index',
            route('admin.customers.show', $loan->customer) => 'admin/customers/show',
            route('field.index') => 'field/index',
            route('field.loans.show', $loan) => 'field/loan',
        ];

        foreach ($screens as $url => $component) {
            $this->actingAs($this->admin)->get($url)
                ->assertOk()
                ->assertInertia(fn (AssertableInertia $page) => $page->component($component));
        }

        foreach (['portfolio', 'delinquency', 'collections', 'disbursements', 'pawns', 'cash'] as $report) {
            $this->actingAs($this->admin)->get(route('admin.reports.index', ['report' => $report]))
                ->assertOk()
                ->assertInertia(fn (AssertableInertia $page) => $page->component('admin/reports/index')->where('current', $report));
        }
    }

    public function test_collector_can_only_open_loans_of_their_own_routes()
    {
        $collector = User::factory()->withRole('Cobrador')->create();
        $own = $this->activeLoan(CollectionRoute::factory()->create(['collector_id' => $collector->id]));
        $other = $this->activeLoan(CollectionRoute::factory()->create());

        $this->actingAs($collector)->get(route('field.loans.show', $own))->assertOk();
        $this->actingAs($collector)->get(route('field.loans.show', $other))->assertForbidden();
        $this->actingAs($collector)->post(route('field.loans.pay', $other), ['amount' => 50, 'method' => 'cash'])->assertForbidden();

        $this->actingAs($collector)->get(route('field.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('loans', 1)->where('loans.0.code', $own->code));
    }

    public function test_field_payment_keeps_gps_distance_and_waits_for_settlement()
    {
        $collector = User::factory()->withRole('Cobrador')->create();
        $customer = Customer::factory()->create(['latitude' => -14.8333, 'longitude' => -64.9]);
        $loan = $this->activeLoan(CollectionRoute::factory()->create(['collector_id' => $collector->id]), $customer);

        $this->actingAs($collector)
            ->post(route('field.loans.pay', $loan), ['amount' => 50, 'method' => 'cash', 'latitude' => -14.8340, 'longitude' => -64.9])
            ->assertSessionHasNoErrors()
            ->assertSessionHas('receipt');

        $payment = LoanPayment::where('loan_id', $loan->id)->sole();
        $this->assertSame(LoanPayment::CHANNEL_FIELD, $payment->channel);
        $this->assertNull($payment->cash_register_id);
        $this->assertEqualsWithDelta(78, $payment->distance_meters, 3);
        $this->assertSame($collector->id, $payment->collector_id);
    }

    public function test_office_cash_payment_needs_an_open_cash_register()
    {
        $loan = $this->activeLoan(CollectionRoute::factory()->create());
        $cashier = User::factory()->withRole('Cajero')->create();

        $this->actingAs($cashier)
            ->post(route('admin.loans.pay', $loan), ['amount' => 50, 'method' => 'cash'])
            ->assertSessionHasErrors('cash_register');

        $this->assertSame(0, LoanPayment::where('loan_id', $loan->id)->count());
    }

    public function test_cash_register_opens_and_closes_from_the_bill_count()
    {
        $cashier = User::factory()->withRole('Cajero')->create();

        $this->actingAs($this->admin)
            ->post(route('admin.cash.store'), ['user_id' => $cashier->id, 'breakdown' => ['200' => 2, '50' => 1, '0.50' => 3, '10' => '']])
            ->assertSessionHasNoErrors();

        $register = app(CashRegisterService::class)->openFor($cashier);
        $this->assertSame('451.50', $register->opening_amount);
        $this->assertSame(['200' => 2, '50' => 1, '0.50' => 3], $register->opening_breakdown);

        $this->actingAs($cashier)
            ->post(route('admin.cash.close', $register), ['breakdown' => ['200' => 2, '50' => 1]])
            ->assertSessionHas('error');

        $register->refresh();
        $this->assertSame('-1.50', $register->difference);
        $this->assertFalse($register->isOpen());
    }

    public function test_the_request_term_is_written_in_days_and_split_by_frequency()
    {
        // 24 días de cobro (Lun a Sáb) cobrando semanal son 4 cuotas; un número de cuotas enviado a mano se ignora
        $product = LoanProduct::factory()->create();
        $customer = Customer::factory()->create();

        $this->actingAs($this->admin)
            ->getJson(route('admin.loans.quote', ['product' => $product->id, 'principal' => 1000, 'term_days' => 24, 'installments' => 10, 'interest_rate' => 25, 'frequency' => 'weekly']))
            ->assertOk()
            ->assertJsonCount(4, 'schedule')
            ->assertJson(['interest' => '250.00', 'installment' => '313.00', 'schedule' => [['due_date' => '2026-12-14'], ['due_date' => '2026-12-21']]]);

        $this->actingAs($this->admin)
            ->post(route('admin.loans.store'), [
                'customer' => $customer->code,
                'loan_product_id' => $product->id,
                'principal' => 1000,
                'term_days' => 36,
                'loan_date' => '2026-12-07',
                'installments' => 10,
                'interest_rate' => 25,
                'frequency' => 'weekly',
                'collection_weekdays' => [1, 2, 3, 4, 5, 6],
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $loan = Loan::where('customer_id', $customer->id)->sole();
        $this->assertSame('25.00', $loan->interest_rate);
        $this->assertSame(PaymentFrequency::Weekly, $loan->frequency);
        // 36 días ajustados a mano = 6 cuotas semanales
        $this->assertSame(6, $loan->installments_count);
        $this->assertSame('1250.00', $loan->total_amount);
    }

    public function test_the_schedule_counts_from_the_loan_date_while_cash_leaves_on_the_disbursement_day()
    {
        // Hoy es lunes 7 de diciembre; el préstamo se carga con fecha martes 1
        $customer = Customer::factory()->create();
        $request = fn (string $date) => $this->actingAs($this->admin)->post(route('admin.loans.store'), [
            'customer' => $customer->code, 'loan_product_id' => LoanProduct::factory()->create()->id, 'principal' => 1000,
            'term_days' => 24, 'loan_date' => $date, 'interest_rate' => 20, 'frequency' => 'daily', 'collection_weekdays' => [1, 2, 3, 4, 5, 6],
        ]);

        $request('2027-12-08')->assertSessionHasErrors('loan_date');
        $request('2026-12-01')->assertSessionHasNoErrors();

        $loan = Loan::where('customer_id', $customer->id)->sole();
        $this->assertSame('2026-12-01', $loan->loan_date->toDateString());
        $loans = app(LoanService::class);
        $loans->approve($loan, $this->admin);
        $loan = $loans->disburse($loan, app(CashRegisterService::class)->open($this->admin, 500000), $this->admin);

        $this->assertSame('2026-12-02', $loan->first_due_date->toDateString());
        $this->assertSame('2026-12-07', $loan->disbursed_at->toDateString());
        $this->assertDatabaseHas('cash_movements', ['source_id' => $loan->id, 'type' => CashMovementType::LoanDisbursement->value, 'amount' => '1000.00']);
        $this->actingAs($this->admin)->get(route('admin.loans.show', $loan))->assertInertia(fn (AssertableInertia $page) => $page->where('loan.loan_date', '2026-12-01'));
    }

    public function test_payment_receipt_renders_for_printing()
    {
        $loan = $this->activeLoan(CollectionRoute::factory()->create());

        $this->actingAs($this->admin)->post(route('admin.loans.pay', $loan), ['amount' => 100, 'method' => 'cash'])->assertSessionHasNoErrors();
        $payment = LoanPayment::where('loan_id', $loan->id)->sole();

        $this->actingAs($this->admin)->get(route('admin.loans.receipt', [$loan, $payment]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('admin/receipt')->where('receipt.number', $payment->number)->where('receipt.total', '100.00'));
    }
}
