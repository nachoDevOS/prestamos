<?php

namespace Tests\Feature\Lending;

use App\Enums\InventoryStatus;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\PawnCategory;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\PawnService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class InventorySaleTest extends TestCase
{
    use RefreshDatabase;

    /** @return array{CashRegister, InventoryItem, InventoryItem} */
    private function inventory(): array
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00'));
        $cashier = User::factory()->withRole('Cajero')->create();
        $this->actingAs($cashier);
        $register = app(CashRegisterService::class)->open($cashier, 100000);
        $service = app(PawnService::class);
        $pawn = $service->importApproved(Customer::factory()->create(), [
            ['pawn_category_id' => PawnCategory::factory()->create()->id, 'description' => 'Teléfono', 'features' => ['Color' => 'Verde'], 'appraised_value' => '500'],
            ['pawn_category_id' => PawnCategory::factory()->jewelry()->create()->id, 'description' => 'Anillos', 'quantity' => 2, 'appraised_value' => '350'],
        ], ['principal' => '600', 'term_months' => 1, 'disbursed_at' => '2026-09-01'], $register);
        $service->forfeit($pawn);

        return [$register, InventoryItem::where('name', 'Teléfono')->sole(), InventoryItem::where('name', 'Anillos')->sole()];
    }

    public function test_pos_keeps_the_preselected_lot_and_redirects_the_old_url(): void
    {
        [$register, , $rings] = $this->inventory();

        $this->get('/admin/inventory/sell')->assertMovedPermanently()->assertRedirectToRoute('admin.pos');
        $this->get(route('admin.pos', ['cart' => [$rings->code]]))
            ->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('admin/sales/pos')
            ->where('cashRegister.code', $register->code)->has('initialCart', 1)
            ->where('initialCart.0.code', $rings->code)->where('initialCart.0.quantity', 2)
            ->where('initialCart.0.sale_price', '350.00'));
    }

    public function test_search_prioritizes_exact_numbers_and_codes_over_newer_partial_matches(): void
    {
        [, $phone, $rings] = $this->inventory();
        $rings->update(['description' => "Similar a {$phone->number} {$phone->code}"]);

        $this->getJson(route('admin.pos.search'))->assertOk()->assertExactJson([]);
        $this->getJson(route('admin.pos.search', ['q' => str_repeat('a', 101)]))->assertUnprocessable()->assertJsonValidationErrors('q');
        $this->getJson(route('admin.pos.search', ['q' => 'Verde']))->assertOk()->assertJsonCount(1)
            ->assertJsonPath('0.code', $phone->code)->assertJsonMissingPath('0.id')->assertJsonMissingPath('0.cost');
        foreach ([$phone->number, strtolower($phone->code)] as $term) {
            $this->getJson(route('admin.pos.search', ['q' => $term]))->assertOk()->assertJsonCount(2)
                ->assertJsonPath('0.code', $phone->code)->assertJsonPath('1.quantity', 2);
        }
    }

    public function test_pos_customer_lookup_only_exposes_active_customers_to_sellers_without_customer_access(): void
    {
        $seller = User::factory()->create()->givePermissionTo('ventas.crear');
        $customer = Customer::factory()->create(['first_name' => 'Celeste'])->refresh();
        Customer::factory()->inactive()->create(['first_name' => 'Celeste']);

        $this->actingAs($seller)->getJson(route('admin.pos.customers', ['q' => 'Celeste']))->assertOk()
            ->assertExactJson([['code' => $customer->code, 'full_name' => $customer->full_name,
                'document' => $customer->document, 'photo_thumb' => null]]);
        $this->getJson(route('admin.customers.search'))->assertForbidden();
    }

    public function test_a_seller_without_history_can_charge_but_does_not_receive_a_receipt_link(): void
    {
        [, $phone] = $this->inventory();
        $seller = User::factory()->create()->givePermissionTo('ventas.crear');
        $this->actingAs($seller);
        $register = app(CashRegisterService::class)->open($seller, 0);

        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'register' => $register->code])
            ->assertRedirectToRoute('admin.pos')->assertSessionHas('success')->assertSessionMissing('receipt');

        $this->assertSame(50000, $register->balanceCents());
        $this->get(route('admin.sales.receipt', Sale::sole()))->assertForbidden();
    }

    public function test_sale_records_the_active_customer_and_keeps_the_original_full_name(): void
    {
        [, $phone] = $this->inventory();
        $customer = Customer::factory()->create(['first_name' => str_repeat('A', 70), 'first_last_name' => str_repeat('B', 70)]);
        $name = $customer->full_name;

        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'customer' => $customer->code, 'buyer_name' => 'Ignorado'])
            ->assertSessionHasNoErrors()->assertRedirectToRoute('admin.pos');

        $sale = Sale::sole();
        $this->assertSame($customer->id, $sale->customer_id);
        $customer->update(['first_name' => 'Otro']);
        $this->get(route('admin.sales.receipt', $sale))->assertInertia(fn (AssertableInertia $page) => $page->where('receipt.customer', $name));
    }

    public function test_an_inactive_customer_or_an_invalid_free_name_prevents_checkout(): void
    {
        [$register, $phone] = $this->inventory();
        $customer = Customer::factory()->inactive()->create();

        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'customer' => $customer->code])->assertSessionHasErrors('customer');
        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'buyer_name' => str_repeat('X', 121)])->assertSessionHasErrors('buyer_name');

        $this->assertDatabaseCount('sales', 0);
        $this->assertSame(40000, $register->balanceCents());
    }

    public function test_history_filters_sales_by_number_buyer_item_and_inclusive_dates(): void
    {
        [$register, $phone, $rings] = $this->inventory();
        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'buyer_name' => 'Compradora', 'method' => 'qr'])->assertSessionHasNoErrors();
        $first = Sale::sole();
        $this->travelTo(CarbonImmutable::parse('2026-12-15 10:00'));
        $this->post(route('admin.sales.store'), ['items' => [$rings->code]])->assertSessionHasNoErrors();
        $second = Sale::latest('id')->firstOrFail();

        foreach ([$first->number, 'Compra', 'Teléfono', $phone->number] as $search) {
            $this->get(route('admin.sales.index', ['search' => $search]))
                ->assertInertia(fn (AssertableInertia $page) => $page->component('admin/sales/index')
                    ->where('sales.total', 1)->where('sales.data.0.code', $first->code)->where('sales.data.0.item_count', 1)->where('sales.data.0.item_names.0', 'Teléfono')
                    ->where('sales.data.0.method', 'QR')->where('sales.data.0.seller', $register->user->name));
        }
        $this->get(route('admin.sales.index', ['from' => '2026-12-15', 'to' => '2026-12-15']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('sales.total', 1)->where('sales.data.0.code', $second->code)
                ->where('stats.today_count', 1)->where('stats.today_total', '350.00')->where('stats.month_total', '850.00'));
        $this->get(route('admin.sales.index', ['to' => '2026-12-14']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('sales.total', 1)->where('sales.data.0.code', $first->code));
        $this->get(route('admin.sales.receipt', $second))->assertInertia(fn (AssertableInertia $page) => $page->where('receipt.customer', 'Venta al público'));
    }

    public function test_inventory_view_and_price_changes_have_separate_permissions_from_sales(): void
    {
        [, $phone] = $this->inventory();
        $viewer = User::factory()->create()->givePermissionTo('inventario.ver');

        $this->actingAs($viewer)->get(route('admin.inventory.index'))->assertOk();
        $this->put(route('admin.inventory.update', $phone), ['sale_price' => '550'])->assertForbidden();
        $this->get(route('admin.sales.index'))->assertForbidden();
        $this->getJson(route('admin.pos.customers'))->assertForbidden();
        $this->actingAs(User::factory()->withRole('Gerente')->create())
            ->put(route('admin.inventory.update', $phone), ['sale_price' => '550'])->assertSessionHasNoErrors();

        $this->assertSame('550.00', $phone->fresh()->sale_price);
    }

    public function test_permission_migration_grants_sales_access_according_to_legacy_roles(): void
    {
        Permission::findByName('inventario.eliminar')->delete();
        $legacy = Permission::findOrCreate('inventario.crear', 'web');
        $seller = Role::findOrCreate('Venta anterior', 'web')->givePermissionTo($legacy);
        $viewer = Role::findOrCreate('Consulta anterior', 'web')->givePermissionTo('inventario.ver');
        $migration = require database_path('migrations/2026_12_14_154817_grant_sales_permissions.php');

        $migration->up();

        $this->assertSoftDeleted($legacy);
        $this->assertFalse($seller->fresh()->hasPermissionTo('inventario.crear'));
        $this->assertTrue($seller->fresh()->hasAllPermissions('ventas.ver', 'ventas.crear'));
        $this->assertTrue($viewer->fresh()->hasPermissionTo('ventas.ver'));
        $this->assertFalse($viewer->fresh()->hasPermissionTo('ventas.crear'));
    }

    public function test_mixed_sale_charges_the_discounted_total_once_and_prints_the_receipt(): void
    {
        [$register, $phone, $rings] = $this->inventory();
        $data = [
            'items' => [$phone->code, $rings->code], 'register' => $register->code,
            'expected_prices' => [$phone->code => '500.00', $rings->code => '350.00'],
            'buyer_name' => 'Comprador de prueba', 'discount' => '25.50',
            'method' => 'mixed', 'cash_amount' => '300', 'qr_amount' => '524.50',
        ];

        $response = $this->post(route('admin.sales.store'), $data)->assertSessionHasNoErrors()->assertRedirect(route('admin.pos'));

        $sale = Sale::sole();
        $receipt = route('admin.sales.receipt', $sale);
        $response->assertSessionHas('receipt', $receipt);
        $this->assertSame('850.00', $sale->subtotal);
        $this->assertSame('824.50', $sale->total);
        $this->assertSame(2, $sale->items()->count());
        $this->assertSame(2, InventoryItem::where('status', InventoryStatus::Sold)->count());
        $this->get($receipt)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('admin/receipt')
            ->where('receipt.number', $sale->number)->where('receipt.total', '824.50')->where('receipt.customer', 'Comprador de prueba')
            ->where('receipt.lines.0.value', 'Bs 500,00')->where('receipt.lines.1.value', 'Bs 350,00')
            ->where('receipt.lines.3.value', '−Bs 25,50')->where('receipt.lines.4.value', 'Mixto (efectivo Bs 300,00 + QR Bs 524,50)'));
        $this->post(route('admin.sales.store'), $data)->assertSessionHasErrors('items');
        $this->assertDatabaseCount('sales', 1);
        $this->assertSame(70000, $register->balanceCents());
        $this->assertSame(52450, $register->qrCents());
        $soldUrl = route('admin.inventory.index', ['status' => 'sold']);
        $this->get($soldUrl)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('items.data.0.sale_code', $sale->code)->where('items.data.1.sale_code', $sale->code));
        $this->actingAs(User::factory()->withRole('Gerente')->create())->get($receipt)->assertOk();
        $this->get(route('admin.sales.index'))->assertOk();
        $this->actingAs(User::factory()->create()->givePermissionTo('inventario.ver', 'inventario.editar', 'ventas.crear'))->get($receipt)->assertForbidden();
        $this->get(route('admin.sales.index'))->assertForbidden();
        $this->get($soldUrl)->assertInertia(fn (AssertableInertia $page) => $page->where('items.data.0.sale_code', null));
        $this->put(route('admin.inventory.update', $phone), ['sale_price' => '600'])->assertSessionHasErrors('sale_price');
        $this->assertSame('500.00', $phone->fresh()->sale_price);
    }

    public function test_a_sold_item_is_excluded_from_search_and_preselection_and_cancels_the_whole_stale_cart(): void
    {
        [$register, $phone, $rings] = $this->inventory();
        $this->post(route('admin.sales.store'), ['items' => [$phone->code]])->assertSessionHasNoErrors();
        $cart = [$phone->code, $rings->code];

        $this->getJson(route('admin.pos.search', ['q' => $phone->code]))->assertOk()->assertExactJson([]);
        $this->get(route('admin.pos', ['cart' => $cart]))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('unavailableCount', 1)
                ->has('initialCart', 1)->where('initialCart.0.code', $rings->code));
        $this->post(route('admin.sales.store'), ['items' => $cart])->assertSessionHasErrors('items');

        $this->assertSame(InventoryStatus::Available, $rings->fresh()->status);
        $this->assertDatabaseCount('sales', 1);
        $this->assertSame(90000, $register->balanceCents());
    }

    public function test_a_price_change_or_a_different_register_requires_another_review(): void
    {
        [$register, $phone] = $this->inventory();
        $data = ['items' => [$phone->code], 'expected_prices' => [$phone->code => '500.00']];

        $this->post(route('admin.sales.store'), $data + ['register' => '0000000000000000'])->assertSessionHasErrors('cash_register');
        $phone->update(['sale_price' => '550.00']);
        $this->post(route('admin.sales.store'), $data)->assertSessionHasErrors([
            'items' => "Cambió el precio de {$phone->number}. Actualizá el carrito y revisá el total.",
        ]);

        $this->assertSame(InventoryStatus::Available, $phone->fresh()->status);
        $this->assertDatabaseCount('sales', 0);
        $this->assertSame(40000, $register->balanceCents());
    }

    #[TestWith(['500'])]
    #[TestWith(['999999999999999999999999999999999999'])]
    #[TestWith(['0.001'])]
    #[TestWith(['-1'])]
    public function test_invalid_discounts_leave_stock_and_cash_untouched(string $discount): void
    {
        [$register, $phone] = $this->inventory();

        $this->post(route('admin.sales.store'), ['items' => [$phone->code], 'discount' => $discount])->assertSessionHasErrors('discount');

        $this->assertDatabaseCount('sales', 0);
        $this->assertSame(InventoryStatus::Available, $phone->fresh()->status);
        $this->assertSame(40000, $register->balanceCents());
    }

    public function test_subtotal_must_fit_the_sale_before_registering_any_payment(): void
    {
        [$register, $phone, $rings] = $this->inventory();
        $phone->update(['sale_price' => '999999999999.00']);
        $this->post(route('admin.sales.store'), ['items' => [$phone->code, $rings->code]])->assertSessionHasErrors('items');
        $this->assertDatabaseCount('sales', 0);
        $this->assertSame(2, InventoryItem::available()->count());
        $this->assertSame(40000, $register->balanceCents());
    }

    public function test_a_lot_cannot_be_added_twice_and_checkout_requires_an_open_register_and_permission(): void
    {
        [$register, , $rings] = $this->inventory();
        $url = route('admin.sales.store');
        $this->post($url, ['items' => [$rings->code, $rings->code]])->assertSessionHasErrors('items.1');
        app(CashRegisterService::class)->close($register->fresh(), 40000, [], null, $register->user);
        $this->getJson(route('admin.pos.search'))->assertForbidden();
        $this->get(route('admin.pos'))->assertInertia(fn (AssertableInertia $page) => $page->where('cashRegister', null));
        $this->post($url, ['items' => [$rings->code]])->assertSessionHasErrors('cash_register');

        $this->actingAs(User::factory()->withRole('Gerente')->create());
        $this->get(route('admin.pos'))->assertForbidden();
        $this->getJson(route('admin.pos.search'))->assertForbidden();
        $this->post($url, ['items' => [$rings->code]])->assertForbidden();

        $this->assertDatabaseCount('sales', 0);
        $this->assertSame(InventoryStatus::Available, $rings->fresh()->status);
    }
}
