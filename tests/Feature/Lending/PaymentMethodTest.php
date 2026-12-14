<?php

namespace Tests\Feature\Lending;

use App\Enums\CashMovementType;
use App\Enums\PaymentMethod;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Pawn;
use App\Models\PawnCategory;
use App\Models\PawnPayment;
use App\Models\Sale;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\PawnService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Forma de pago de los cobros (empeños y ventas): efectivo, QR o mixto.
 * El efectivo suma al saldo de la caja; el QR queda registrado aparte. Mixto: los dos montos > 0 y suman el total.
 */
class PaymentMethodTest extends TestCase
{
    use RefreshDatabase;

    private CashRegister $register;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-08 10:00'));
        $cashier = User::factory()->withRole('Administrador')->create();
        $this->actingAs($cashier);
        $this->register = app(CashRegisterService::class)->open($cashier, 1000000);
    }

    /** Celular avaluado en 2000, préstamo de 1000 al 10 % → interés de 100 al mes. Deja la caja en 9000. */
    private function pawn(): Pawn
    {
        return app(PawnService::class)->importApproved(Customer::factory()->create(), [[
            'pawn_category_id' => PawnCategory::factory()->create()->id,
            'description' => 'Samsung A54',
            'appraised_value' => '2000',
        ]], ['principal' => '1000', 'term_months' => 1], $this->register);
    }

    public function test_a_mixed_payment_puts_the_cash_in_the_register_and_records_the_qr_apart()
    {
        $pawn = $this->pawn();

        $this->post(route('admin.pawns.pay', $pawn), ['months' => 1, 'method' => 'mixed', 'cash_amount' => '60', 'qr_amount' => '40'])
            ->assertSessionHasNoErrors();

        $payment = PawnPayment::firstOrFail();
        $this->assertSame(PaymentMethod::Mixed, $payment->method);
        $this->assertSame(['60.00', '40.00'], [$payment->cash_amount, $payment->qr_amount]);
        $this->assertSame(906000, $this->register->balanceCents());
        $this->assertSame(4000, $this->register->qrCents());
        $this->assertSame(2, $this->register->movements()->where('type', CashMovementType::PawnPayment)->count());
    }

    public function test_a_mixed_payment_needs_both_amounts_and_they_must_add_up_to_the_total()
    {
        $pawn = $this->pawn();

        $this->post(route('admin.pawns.pay', $pawn), ['months' => 1, 'method' => 'mixed', 'cash_amount' => '100', 'qr_amount' => '0'])
            ->assertSessionHasErrors('cash_amount');
        $this->post(route('admin.pawns.pay', $pawn), ['months' => 1, 'method' => 'mixed', 'cash_amount' => '50', 'qr_amount' => '40'])
            ->assertSessionHasErrors('qr_amount');

        $this->assertSame(0, PawnPayment::count());
        $this->assertSame(900000, $this->register->balanceCents());
    }

    public function test_a_qr_sale_does_not_change_the_cash_in_the_register()
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-24 10:00'));
        app(PawnService::class)->forfeit($pawn);

        $this->post(route('admin.sales.store'), ['items' => [InventoryItem::firstOrFail()->code], 'method' => 'qr'])
            ->assertSessionHasNoErrors();

        $sale = Sale::firstOrFail();
        $this->assertSame(PaymentMethod::Qr, $sale->method);
        $this->assertSame(['0.00', '2000.00'], [$sale->cash_amount, $sale->qr_amount]);
        $this->assertSame(900000, $this->register->balanceCents());
        $this->assertSame(200000, $this->register->qrCents());
    }
}
