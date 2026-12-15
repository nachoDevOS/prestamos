<?php

namespace Tests\Feature\Lending;

use App\Enums\InventoryOrigin;
use App\Enums\InventoryStatus;
use App\Models\CashMovement;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\PawnCategory;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\InventoryService;
use App\Services\PawnService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class InventoryManualTest extends TestCase
{
    use RefreshDatabase;

    /** @return array{name:string, description:string, pawn_category:int, cost:string, sale_price:string} */
    private function data(PawnCategory $category): array
    {
        return [
            'name' => 'Reloj',
            'description' => 'Correa de cuero',
            'pawn_category' => $category->id,
            'cost' => '82.75',
            'sale_price' => '120',
        ];
    }

    private function manualItem(): InventoryItem
    {
        $data = $this->data(PawnCategory::factory()->create());

        return app(InventoryService::class)->registerManual($data + ['quantity' => 1], null)->sole();
    }

    private function forfeitedItem(User $user): InventoryItem
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00'));
        $register = app(CashRegisterService::class)->open($user, 100000);
        $service = app(PawnService::class);
        $pawn = $service->importApproved(Customer::factory()->create(), [
            ['pawn_category_id' => PawnCategory::factory()->jewelry()->create()->id, 'description' => 'Anillo', 'appraised_value' => '500'],
        ], ['principal' => '300', 'term_months' => 1, 'disbursed_at' => '2026-09-01'], $register);
        $service->forfeit($pawn);

        return InventoryItem::whereNotNull('pawn_item_id')->sole();
    }

    public function test_registration_numbers_each_unit_and_shares_the_photo_without_moving_cash(): void
    {
        $disk = Storage::fake(config('filesystems.default'));
        $manager = User::factory()->withRole('Gerente')->create();
        $category = PawnCategory::factory()->create();
        $movements = CashMovement::count();

        $this->actingAs($manager)->post(route('admin.inventory.store'), $this->data($category) + [
            'quantity' => 3, 'photo' => UploadedFile::fake()->image('reloj.jpg'), 'origin' => 'pawn', 'status' => 'sold',
        ])->assertSessionHasNoErrors()->assertSessionHas('success', 'Se registraron 3 artículos: IN-000001 a IN-000003.');

        $items = InventoryItem::orderBy('id')->get();
        $this->assertSame(['IN-000001', 'IN-000002', 'IN-000003'], $items->pluck('number')->all());
        $this->assertCount(3, $items->pluck('code')->unique());
        $this->assertStringEndsWith('.avif', $items->first()->photo);
        $disk->assertExists($items->first()->photo);
        foreach ($items as $item) {
            $this->assertSame(InventoryOrigin::Manual, $item->origin);
            $this->assertNull($item->pawn_item_id);
            $this->assertSame(InventoryStatus::Available, $item->status);
            $this->assertSame($manager->id, $item->registerUser_id);
            $this->assertSame('Gerente', $item->registerRole);
            $this->assertSame($category->id, $item->pawn_category_id);
            $this->assertSame('82.75', $item->cost);
            $this->assertSame('120.00', $item->sale_price);
            $this->assertSame($items->first()->photo, $item->photo);
        }
        $this->assertDatabaseCount('cash_movements', $movements);
    }

    #[TestWith(['pawn_category', null, 'Elegí una categoría.'])]
    #[TestWith(['quantity', 0, 'La cantidad debe estar entre 1 y 50.'])]
    #[TestWith(['quantity', 51, 'La cantidad debe estar entre 1 y 50.'])]
    #[TestWith(['sale_price', 0, 'Ingresá un precio de venta entero, mayor que cero y de hasta 12 cifras.'])]
    #[TestWith(['sale_price', '1.5', 'Ingresá un precio de venta entero, mayor que cero y de hasta 12 cifras.'])]
    #[TestWith(['cost', '-0.01', 'El costo no puede ser negativo.'])]
    public function test_invalid_values_prevent_registration(string $field, int|string|null $value, string $message): void
    {
        $data = $this->data(PawnCategory::factory()->create()) + ['quantity' => 1];
        $data[$field] = $value;

        $this->actingAs(User::factory()->withRole('Gerente')->create())->post(route('admin.inventory.store'), $data)
            ->assertSessionHasErrors([$field => $message]);

        $this->assertDatabaseCount('inventory_items', 0);
    }

    public function test_inactive_and_deleted_categories_cannot_be_used(): void
    {
        $inactive = PawnCategory::factory()->create(['is_active' => false]);
        $deleted = PawnCategory::factory()->silver()->create();
        $deleted->delete();
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        foreach ([$inactive, $deleted] as $category) {
            $this->post(route('admin.inventory.store'), $this->data($category) + ['quantity' => 1])
                ->assertSessionHasErrors(['pawn_category' => 'Elegí una categoría activa.']);
        }

        $this->assertDatabaseCount('inventory_items', 0);
    }

    public function test_edit_changes_a_single_item_and_can_keep_replace_or_remove_its_photo(): void
    {
        $disk = Storage::fake(config('filesystems.default'));
        $this->actingAs(User::factory()->create()->givePermissionTo('inventario.crear'));
        $item = $this->manualItem();
        $url = route('admin.inventory.manual.update', $item);
        $category = PawnCategory::factory()->silver()->create();
        $data = ['_method' => 'put', 'name' => 'Pulsera', 'description' => 'Plata', 'cost' => '0', 'sale_price' => '150', 'pawn_category' => $category->id];

        $this->post($url, $data + ['photo' => UploadedFile::fake()->image('pulsera.jpg')])->assertSessionHasNoErrors();

        $updated = $item->fresh();
        $this->assertSame('Pulsera', $updated->name);
        $this->assertSame('Plata', $updated->description);
        $this->assertSame('0.00', $updated->cost);
        $this->assertSame('150.00', $updated->sale_price);
        $this->assertSame($category->id, $updated->pawn_category_id);
        $this->assertSame($item->number, $updated->number);
        $disk->assertExists($updated->photo);
        $this->post($url, $data)->assertSessionHasNoErrors();
        $this->assertSame($updated->photo, $item->fresh()->photo);
        $this->post($url, $data + ['photo' => UploadedFile::fake()->image('otra.jpg')])->assertSessionHasNoErrors();
        $this->assertNotSame($updated->photo, $item->fresh()->photo);
        $this->post($url, $data + ['remove_photo' => true])->assertSessionHasNoErrors();
        $this->assertNull($item->fresh()->photo);
        $this->post($url, $data + ['quantity' => 2])->assertSessionHasErrors('quantity');
        $this->assertDatabaseCount('inventory_items', 1);
        $this->assertDatabaseCount('cash_movements', 0);
    }

    public function test_removal_is_audited_and_hides_the_item_from_inventory_and_pos(): void
    {
        $manager = User::factory()->withRole('Administrador')->create();
        $this->actingAs($manager);
        $item = $this->manualItem();
        app(CashRegisterService::class)->open($manager, 0);

        $this->delete(route('admin.inventory.destroy', $item))->assertSessionHasNoErrors()->assertSessionHas('success');

        $this->assertSoftDeleted('inventory_items', ['id' => $item->id, 'deleteUser_id' => $manager->id, 'deleteRole' => 'Administrador']);
        $this->assertSoftDeleted($item->publicCode);
        $this->get(route('admin.inventory.index'))->assertInertia(fn (AssertableInertia $page) => $page->where('items.total', 0)->where('stats.available', 0));
        $this->getJson(route('admin.pos.search', ['q' => $item->number]))->assertOk()->assertExactJson([]);
        $this->assertDatabaseCount('cash_movements', 0);
    }

    public function test_cashiers_cannot_register_edit_or_remove_manual_items(): void
    {
        $item = $this->manualItem();
        $this->actingAs(User::factory()->withRole('Cajero')->create());
        $data = ['name' => 'Otro'] + $this->data($item->category);

        $this->post(route('admin.inventory.store'), $data + ['quantity' => 1])->assertForbidden();
        $this->put(route('admin.inventory.manual.update', $item), $data)->assertForbidden();
        $this->delete(route('admin.inventory.destroy', $item))->assertForbidden();

        $this->assertSame('Reloj', InventoryItem::sole()->name);
        $this->assertDatabaseCount('inventory_items', 1);
    }

    public function test_pawn_items_cannot_be_edited_or_removed_manually(): void
    {
        $manager = User::factory()->withRole('Gerente')->create();
        $this->actingAs($manager);
        $item = $this->forfeitedItem($manager);

        $this->put(route('admin.inventory.manual.update', $item), $this->data($item->category))->assertSessionHasErrors('item');
        $this->delete(route('admin.inventory.destroy', $item))->assertSessionHasErrors('item');

        $this->assertSame('Anillo', InventoryItem::sole()->name);
    }

    public function test_pos_sells_a_manual_unit_and_it_can_no_longer_be_edited_or_removed(): void
    {
        $user = User::factory()->withRole('Administrador')->create();
        $this->actingAs($user);
        $register = app(CashRegisterService::class)->open($user, 0);
        $item = $this->manualItem();
        $this->getJson(route('admin.pos.search', ['q' => $item->number]))->assertOk()->assertJsonPath('0.origin', 'manual')
            ->assertJsonPath('0.origin_label', 'Manual')->assertJsonPath('0.quantity', 1);
        $this->get(route('admin.pos', ['cart' => [$item->code]]))->assertInertia(fn (AssertableInertia $page) => $page->where('initialCart.0.origin', 'manual'));

        $this->post(route('admin.sales.store'), ['items' => [$item->code]])->assertSessionHasNoErrors()->assertRedirectToRoute('admin.pos');

        $this->assertSame(InventoryStatus::Sold, $item->fresh()->status);
        $this->assertSame(12000, $register->balanceCents());
        $this->put(route('admin.inventory.manual.update', $item), ['name' => 'Otro'] + $this->data($item->category))->assertSessionHasErrors('item');
        $this->delete(route('admin.inventory.destroy', $item))->assertSessionHasErrors('item');
        $this->assertSame('Reloj', InventoryItem::sole()->name);
    }

    public function test_origin_filter_separates_items_and_only_authorized_viewers_receive_the_pawn_link(): void
    {
        $manager = User::factory()->withRole('Gerente')->create();
        $this->actingAs($manager);
        $manual = $this->manualItem();
        $pawn = $this->forfeitedItem($manager)->pawnItem->pawn;
        $url = route('admin.inventory.index', ['origin' => 'pawn']);

        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page->where('filters.origin', 'pawn')->where('items.total', 1)
            ->where('items.data.0.origin_label', 'Empeño')->where('items.data.0.pawn_number', $pawn->number)->where('items.data.0.pawn_code', $pawn->code));
        $this->get(route('admin.inventory.index', ['origin' => 'manual']))->assertInertia(fn (AssertableInertia $page) => $page->where('items.total', 1)
            ->where('items.data.0.code', $manual->code)->where('items.data.0.origin', 'manual')->where('items.data.0.pawn_number', null));
        $this->actingAs(User::factory()->create()->givePermissionTo('inventario.ver'))->get($url)
            ->assertInertia(fn (AssertableInertia $page) => $page->where('items.data.0.pawn_number', $pawn->number)->where('items.data.0.pawn_code', null));
    }

    public function test_origin_migration_classifies_existing_items_including_soft_deleted_rows(): void
    {
        $manager = User::factory()->withRole('Gerente')->create();
        $this->actingAs($manager);
        $manual = $this->manualItem();
        $manual->delete();
        $pawn = $this->forfeitedItem($manager);
        $migration = require database_path('migrations/2026_12_14_193210_add_origin_to_inventory_items_table.php');

        $migration->down();
        $migration->up();

        $this->assertSame(InventoryOrigin::Pawn, $pawn->fresh()->origin);
        $this->assertSame(InventoryOrigin::Manual, InventoryItem::onlyTrashed()->findOrFail($manual->id)->origin);
    }

    public function test_permission_migration_grants_manual_access_to_editors_without_reactivating_old_sellers(): void
    {
        $editor = Role::findOrCreate('Precios', 'web')->givePermissionTo('inventario.editar');
        $legacy = Permission::findByName('inventario.crear');
        $seller = Role::findOrCreate('Ventas anteriores', 'web')->givePermissionTo($legacy);
        $legacy->delete();
        $migration = require database_path('migrations/2026_12_14_193210_grant_manual_inventory_permissions.php');

        $migration->up();

        $this->assertTrue($editor->fresh()->hasAllPermissions('inventario.crear', 'inventario.eliminar'));
        $this->assertFalse($seller->fresh()->hasAnyPermission('inventario.crear', 'inventario.eliminar'));
        $this->assertSoftDeleted($legacy);
    }
}
