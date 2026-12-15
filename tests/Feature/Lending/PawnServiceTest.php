<?php

namespace Tests\Feature\Lending;

use App\Enums\InventoryStatus;
use App\Enums\PawnItemStatus;
use App\Enums\PawnPaymentType;
use App\Enums\PawnStatus;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Pawn;
use App\Models\PawnCategory;
use App\Models\Setting;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\PawnContractService;
use App\Services\PawnInterestSchedule;
use App\Services\PawnService;
use App\Services\SaleService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/**
 * Empeños: tope por avalúo, interés por mes empezado, renovación, rescate, adjudicación y venta.
 * Correr solo estas: php artisan test --filter=PawnServiceTest
 */
class PawnServiceTest extends TestCase
{
    use RefreshDatabase;

    private CashRegister $register;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-08 10:00'));
        $cashier = User::factory()->withRole('Cajero')->create();
        $this->actingAs($cashier);
        $this->register = app(CashRegisterService::class)->open($cashier, 1000000);
    }

    /** @return array{customer: string, principal: string, term_months: int, storage_location: string, notes: string, items: list<array<string, mixed>>} */
    private function registration(Customer $customer): array
    {
        return [
            'customer' => $customer->code,
            'principal' => '812.00',
            'term_months' => 2,
            'storage_location' => 'Bóveda 3',
            'notes' => 'Bolsa sellada',
            'items' => [
                [
                    'pawn_category_id' => PawnCategory::factory()->create()->id,
                    'description' => 'Celular',
                    'features' => ['Marca' => 'Samsung', 'Serie' => ''],
                    'appraised_value' => '500.00',
                    'loan_amount' => '300.00',
                ],
                [
                    'pawn_category_id' => PawnCategory::factory()->jewelry()->create()->id,
                    'description' => 'Anillos',
                    'quantity' => 2,
                    'weight_grams' => '2.00',
                    'karat' => 18,
                    'appraised_value' => '640.00',
                    'loan_amount' => '512.00',
                ],
            ],
        ];
    }

    public function test_registration_persists_the_contract_items_photo_and_one_cash_outflow(): void
    {
        $disk = Storage::fake(config('filesystems.default'));
        $customer = Customer::factory()->create();
        $data = $this->registration($customer);
        $data['items'][0]['photo'] = UploadedFile::fake()->image('foto.jpg', 320, 320);

        $response = $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();

        $pawn = Pawn::sole();
        $response->assertRedirect(route('admin.pawns.show', $pawn));
        $this->assertSame(PawnStatus::Pending, $pawn->status);
        $this->assertNull($pawn->number);
        $this->assertNull($pawn->disbursed_at);
        $this->assertNull($pawn->due_date);
        $this->assertNull($pawn->disbursement_cash_register_id);
        $this->assertSame('0.00', $pawn->principal_balance);
        $this->assertSame(1000000, $this->register->balanceCents());
        $code = $pawn->code;
        $this->travelTo(CarbonImmutable::parse('2027-01-31 11:30'));
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('pawn.status', 'pending')->where('contract', null)->has('interests', 0));
        $this->artisan('pawns:contracts')->assertSuccessful();
        $this->artisan('pawns:interests', ['--history' => true])->assertSuccessful();
        $this->assertDatabaseCount('pawn_contracts', 0);
        $this->assertDatabaseCount('pawn_interests', 0);
        $url = route('admin.pawns.approve', $pawn);
        $this->post($url, ['draft_version' => 1])->assertSessionHasNoErrors();
        $this->post($url, ['draft_version' => 1])->assertSessionHasErrors('pawn');
        $pawn->refresh();
        $this->assertSame(PawnStatus::Active, $pawn->status);
        $this->assertSame($code, $pawn->code);
        $this->assertSame('EM-000001', $pawn->number);
        $this->assertSame($this->register->id, $pawn->disbursement_cash_register_id);
        $this->assertSame($this->register->user_id, $pawn->approved_by);
        $this->assertSame('2027-01-31 11:30', $pawn->approved_at->format('Y-m-d H:i'));
        $this->assertSame($customer->id, $pawn->customer_id);
        $this->assertSame($this->register->user_id, $pawn->registerUser_id);
        $this->assertSame('Cajero', $pawn->registerRole);
        $this->assertSame('Bóveda 3', $pawn->storage_location);
        $this->assertSame('Bolsa sellada', $pawn->notes);
        $this->assertSame('1140.00', $pawn->appraised_total);
        $this->assertSame('812.00', $pawn->principal_balance);
        $this->assertSame('2027-03-31', $pawn->due_date->toDateString());
        $this->assertSame('2027-01-31', $pawn->interest_paid_until->toDateString());
        $this->assertSame(30, $pawn->grace_days);
        $this->assertCount(2, $pawn->items);
        [$phone, $rings] = $pawn->items->sortBy('id')->values();
        $this->assertSame(['Marca' => 'Samsung'], $phone->features);
        $disk->assertExists($phone->photo);
        $this->assertSame(2, $rings->quantity);
        $this->assertSame('2.00', $rings->weight_grams);
        $this->assertSame(18, $rings->karat);
        $this->assertSame('512.00', $rings->loan_amount);
        $this->assertSame(PawnItemStatus::InCustody, $rings->status);
        $movement = $this->register->movements()->where('type', 'pawn_disbursement')->sole();
        $this->assertTrue($pawn->is($movement->source));
        $this->assertSame('out', $movement->direction);
        $this->assertSame('812.00', $movement->amount);
        $this->assertSame('2027-01-31', $movement->occurred_at->toDateString());
        $this->assertSame(918800, $this->register->balanceCents());
        $this->get(route('admin.pawns.index'))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('pawns.data.0.code', $pawn->code)->where('stats.capital', '812.00'));
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('statement.monthly_interest', '70.96')->has('items', 2));
    }

    public function test_approval_generates_elapsed_months_from_the_selected_date_and_keeps_the_actual_cash_date(): void
    {
        $this->travelTo(CarbonImmutable::parse('2028-02-15 10:00'));
        $this->get(route('admin.pawns.create'))->assertInertia(fn (AssertableInertia $page) => $page->where('today', '2028-02-15'));
        $data = $this->registration(Customer::factory()->create()) + ['disbursed_at' => '2028-01-31'];
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $pawn = Pawn::sole();
        $this->get(route('admin.pawns.edit', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('draft.disbursed_at', '2028-01-31'));
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('pawn.proposed_date', '2028-01-31')->where('pawn.disbursed_at', null)
            ->where('pawn.due_date', null)->where('statement.interest_due', '0.00')->has('interests', 0));
        $this->artisan('pawns:contracts')->assertSuccessful();
        $this->artisan('pawns:interests', ['--history' => true])->assertSuccessful();
        $this->assertDatabaseCount('pawn_contracts', 0);
        $this->assertDatabaseCount('pawn_interests', 0);
        $this->assertSame(1000000, $this->register->balanceCents());

        $this->travelTo(CarbonImmutable::parse('2028-03-01 09:30'));
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 1])->assertSessionHasNoErrors();

        $pawn->refresh();
        $this->assertSame('2028-01-31', $pawn->disbursed_at->toDateString());
        $this->assertSame('2028-01-31', $pawn->interest_paid_until->toDateString());
        $this->assertSame('2028-03-31', $pawn->due_date->toDateString());
        $this->assertSame('2028-03-01 09:30', $pawn->approved_at->format('Y-m-d H:i'));
        $movement = $this->register->movements()->where('type', 'pawn_disbursement')->sole();
        $this->assertSame('2028-03-01', $movement->occurred_at->toDateString());
        $this->assertSame(918800, $this->register->balanceCents());
        $this->assertDatabaseCount('pawn_contracts', 1);
        $this->assertDatabaseCount('pawn_interests', 2);
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('statement.interest_due', '141.92')->has('interests', 2)
            ->where('interests.1.start_date', '2028-02-01')->where('interests.1.end_date', '2028-02-29')
            ->where('interests.0.start_date', '2028-03-01')->where('interests.0.end_date', '2028-03-31')
            ->where('interests.1.receipt', null)->where('interests.0.receipt', null));
    }

    public function test_mixed_collateral_has_one_protected_pdf_unchanged_by_repayment(): void
    {
        Storage::fake(config('filesystems.default'));
        $customer = Customer::factory()->create();
        $data = $this->registration($customer);
        $data['items'][0]['photo'] = UploadedFile::fake()->image('foto.jpg', 320, 320);
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $pawn = Pawn::sole();
        $phone = $pawn->items()->first();
        $this->assertStringStartsWith('data:image/jpeg;base64,', $phone->contract_thumbnail);
        unset($data['items'][0]['photo']);
        $data['items'][0]['id'] = $phone->id;
        $data['items'][1]['id'] = $pawn->items()->latest('id')->first()->id;
        $this->post(route('admin.pawns.update', $pawn), $data + ['_method' => 'put', 'draft_version' => 1])->assertSessionHasNoErrors();
        $this->assertSame($phone->contract_thumbnail, $phone->fresh()->contract_thumbnail);
        $this->assertSame($phone->photo, $phone->fresh()->photo);
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 2, 'register' => $this->register->code])->assertSessionHasNoErrors();
        $pawn->refresh();
        $url = route('admin.pawns.contract', $pawn);
        $pdf = $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('Content-Disposition', 'inline; filename="Contrato-'.$pawn->number.'.pdf"')->getContent();
        $this->assertStringStartsWith('%PDF-', $pdf);
        $this->assertSame(hash('sha256', $pdf), $pawn->contract->sha256);
        $this->assertFalse($pawn->contract->reconstructed);
        $this->assertDatabaseCount('pawn_contracts', 1);
        app(PawnService::class)->pay($pawn, 1, 20000, $this->register);
        $customer->update(['first_name' => 'Otro']);
        $this->artisan('pawns:contracts')->expectsOutput('Contratos reconstruidos: 0.')->assertSuccessful();
        $this->get($url.'?download=1')->assertDownload('Contrato-'.$pawn->number.'.pdf')->assertContent($pdf);
        $this->actingAs(User::factory()->create())->get($url)->assertForbidden();
    }

    public function test_historical_contract_with_unavailable_photo_is_reconstructed_once(): void
    {
        Storage::fake(config('filesystems.default'));
        $original = $this->pawn();
        $legacy = $original->replicate();
        $legacy->number = 'EM-999999';
        $legacy->save();
        $legacy->items()->create([...$original->items()->sole()->attributesToArray(), 'photo' => 'pawns/missing.avif']);
        $this->artisan('pawns:contracts')->expectsOutput('Contratos reconstruidos: 1.')->assertSuccessful();
        $contract = $legacy->contract()->sole();
        $this->assertTrue($contract->reconstructed);
        $this->assertStringStartsWith('%PDF-', $contract->pdf());
        $this->artisan('pawns:contracts')->expectsOutput('Contratos reconstruidos: 0.')->assertSuccessful();
    }

    public function test_contract_generation_failure_leaves_the_pawn_pending(): void
    {
        $this->mock(PawnContractService::class)->shouldReceive('issue')->once()->andThrow(ValidationException::withMessages(['pawn' => 'Error de contrato']));
        $this->post(route('admin.pawns.store'), $this->registration(Customer::factory()->create()))->assertSessionHasNoErrors();
        $this->post(route('admin.pawns.approve', Pawn::sole()), ['draft_version' => 1])->assertSessionHasErrors('pawn');
        $this->assertSame(PawnStatus::Pending, Pawn::sole()->status);
        $this->assertDatabaseCount('pawn_contracts', 0);
        $this->assertSame(1000000, $this->register->balanceCents());
    }

    public function test_a_failed_photo_write_rolls_back_the_disbursement(): void
    {
        $data = $this->registration(Customer::factory()->create());
        $data['items'][1]['photo'] = UploadedFile::fake()->image('foto.jpg', 320, 320);
        Storage::shouldReceive('disk->makeDirectory')->andReturnTrue();
        Storage::shouldReceive('disk->put')->andReturnFalse();

        $this->post(route('admin.pawns.store'), $data)->assertSessionHasErrors('items.1.photo');
        $this->assertDatabaseCount('pawns', 0);
        $this->assertDatabaseCount('pawn_items', 0);
        $this->assertSame(1000000, $this->register->balanceCents());
    }

    public function test_pending_pawn_can_be_edited_and_archived_without_a_register(): void
    {
        $cash = app(CashRegisterService::class);
        $cash->close($this->register->fresh(), 1000000, [], null, $this->register->user);
        $data = $this->registration(Customer::factory()->create());
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $pawn = Pawn::sole();
        $this->get(route('admin.pawns.edit', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('draft.items.1.appraised_value', '320.00')->where('draft.items.1.weight_grams', '1.00'));
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 1])->assertSessionHasErrors('cash_register');
        $this->delete(route('admin.pawns.destroy', $pawn), ['draft_version' => 1])->assertForbidden();
        $this->actingAs(User::factory()->withRole('Administrador')->create());
        $item = $pawn->items()->first();
        $data['items'] = [[...$data['items'][0], 'id' => $item->id, 'description' => 'Corregido']];
        $data['principal'] = '300';
        $data['draft_version'] = 1;
        $this->put(route('admin.pawns.update', $pawn), $data)->assertSessionHasNoErrors();
        $this->assertSame('Corregido', $item->fresh()->description);
        $this->assertSame('300.00', $pawn->fresh()->principal);
        $this->delete(route('admin.pawns.destroy', $pawn), ['draft_version' => 1])->assertSessionHasErrors('pawn');
        $this->delete(route('admin.pawns.destroy', $pawn), ['draft_version' => 2])->assertSessionHasNoErrors();
        $this->assertSoftDeleted($pawn);
        $this->assertSoftDeleted($item);
        $this->assertSoftDeleted($pawn->publicCode);
    }

    public function test_approval_uses_the_approvers_register_and_blocks_stale_edits(): void
    {
        $data = $this->registration(Customer::factory()->create());
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $pawn = Pawn::sole();
        $this->post(route('admin.pawns.pay', $pawn), ['months' => 1])->assertSessionHasErrors('pawn');
        $this->get(route('admin.pawns.contract', $pawn))->assertNotFound();
        $this->put(route('admin.pawns.update', $pawn), $data + ['draft_version' => 1])->assertSessionHasNoErrors();
        $admin = User::factory()->withRole('Administrador')->create();
        $this->actingAs($admin);
        $register = app(CashRegisterService::class)->open($admin, 100000);
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 1])->assertSessionHasErrors('pawn');
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 2, 'register' => $this->register->code])->assertSessionHasErrors('cash_register');
        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 2, 'register' => $register->code])->assertSessionHasNoErrors();
        $this->assertSame($admin->id, $pawn->fresh()->approved_by);
        $this->assertSame($this->register->user_id, $pawn->fresh()->registerUser_id);
        $this->assertSame(18800, $register->balanceCents());
        $this->assertSame(1000000, $this->register->balanceCents());
        $this->put(route('admin.pawns.update', $pawn), $data + ['draft_version' => 2])->assertSessionHasErrors('pawn');
        $this->delete(route('admin.pawns.destroy', $pawn), ['draft_version' => 2])->assertSessionHasErrors('pawn');
    }

    public function test_a_register_closed_after_loading_cannot_disburse(): void
    {
        app(CashRegisterService::class)->close($this->register->fresh(), 1000000, [], null, $this->register->user);
        $this->expectException(ValidationException::class);
        $this->pawn();
    }

    public function test_the_list_includes_pawns_due_in_exactly_seven_days(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-01'));
        $this->get(route('admin.pawns.index', ['status' => 'due_soon']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('pawns.data.0.code', $pawn->code)->where('stats.due_soon', 1));
    }

    public function test_an_inactive_customer_cannot_register_a_pawn(): void
    {
        $data = $this->registration(Customer::factory()->inactive()->create());
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasErrors('customer');
        $this->assertDatabaseCount('pawns', 0);
    }

    public function test_the_confirmed_total_must_match_the_items(): void
    {
        $data = $this->registration(Customer::factory()->create());
        $data['principal'] = '811.99';
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasErrors('principal');
        $this->assertDatabaseCount('pawns', 0);
        $this->assertSame(1000000, $this->register->balanceCents());
    }

    public function test_insufficient_cash_preserves_the_pending_application_and_photo(): void
    {
        $data = $this->registration(Customer::factory()->create());
        $disk = Storage::fake(config('filesystems.default'));
        $data['items'][0]['photo'] = UploadedFile::fake()->image('foto.jpg', 320, 320);
        $data['items'][0]['appraised_value'] = '12000';
        $data['items'][0]['loan_amount'] = '10000';
        $data['principal'] = '10512';
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $this->post(route('admin.pawns.approve', Pawn::sole()), ['draft_version' => 1])->assertSessionHasErrors('amount');
        $this->assertSame(PawnStatus::Pending, Pawn::sole()->status);
        $this->assertNull(Pawn::sole()->number);
        $this->assertDatabaseCount('pawn_items', 2);
        $disk->assertExists(Pawn::sole()->items()->first()->photo);
        $this->assertSame(1000000, $this->register->balanceCents());
    }

    public function test_the_grace_period_filter_excludes_forfeitable_pawns(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-23 10:00'));
        $url = route('admin.pawns.index', ['status' => 'due']);
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page->where('pawns.data.0.code', $pawn->code));
        $this->travel(1)->day();
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page->has('pawns.data', 0));
    }

    public function test_a_stale_contract_cannot_be_forfeited_twice(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $service = app(PawnService::class);
        $service->forfeit($pawn->fresh());
        $this->expectException(ValidationException::class);
        $service->forfeit($pawn);
    }

    /** Celular avaluado en 2000 (se presta hasta el 60 %) → préstamo de 1000 al 10 % mensual, a 1 mes. */
    private function pawn(string $principal = '1000'): Pawn
    {
        $category = PawnCategory::factory()->create();

        return app(PawnService::class)->importApproved(Customer::factory()->create(), [[
            'pawn_category_id' => $category->id,
            'description' => 'Samsung A54',
            'features' => ['Marca' => 'Samsung', 'Modelo' => 'A54', 'Estado' => ''],
            'appraised_value' => '2000',
        ]], ['principal' => $principal, 'term_months' => 1], $this->register);
    }

    public function test_the_loan_can_go_over_the_recommended_percentage_but_not_over_the_appraisal()
    {
        $this->assertSame('1300.00', $this->pawn('1300')->principal);

        $this->expectException(ValidationException::class);
        $this->pawn('2000.01');
    }

    public function test_creating_a_pawn_takes_the_money_from_the_cash_register()
    {
        $pawn = $this->pawn();

        $this->assertSame(PawnStatus::Active, $pawn->status);
        $this->assertSame('2027-01-08', $pawn->due_date->toDateString());
        $this->assertSame(['Marca' => 'Samsung', 'Modelo' => 'A54'], $pawn->items()->first()->features);
        $this->assertSame(900000, $this->register->balanceCents());
    }

    #[TestWith(['2027-01-29', '2027-02-28', '2027-03-29', '2027-04-29'])]
    #[TestWith(['2027-01-30', '2027-02-28', '2027-03-30', '2027-04-30'])]
    #[TestWith(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])]
    #[TestWith(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30'])]
    public function test_separate_and_advance_payments_recover_the_original_day(string $start, string $february, string $march, string $april): void
    {
        $this->travelTo(CarbonImmutable::parse($start));
        $service = app(PawnService::class);
        $separate = $this->pawn();
        $advance = $this->pawn();
        $this->assertCount(0, $advance->interests);
        $receipt = $service->pay($advance, 2, 0, $this->register);
        $this->assertSame('200.00', $receipt->interest_amount);
        $this->assertSame([$february, $march], $receipt->interests->map(fn ($row) => $row->end_date->toDateString())->all());

        $this->travelTo(CarbonImmutable::parse($february.' 18:30'));
        $service->pay($separate, 1, 0, $this->register);
        $this->assertSame($march, $separate->fresh()->due_date->toDateString());
        $this->travelTo(CarbonImmutable::parse($march.' 18:30'));
        $this->assertSame(1, $service->monthsDue($separate->fresh(), now()->toImmutable()));
        $service->pay($separate, 1, 0, $this->register);
        foreach ([$separate->fresh(), $advance->fresh()] as $pawn) {
            $this->assertSame($march, $pawn->interest_paid_until->toDateString());
            $this->assertSame($april, $pawn->due_date->toDateString());
            $this->assertSame(0, $service->statement($pawn)['months_due']);
            $this->assertSame(1, $service->monthsDue($pawn, CarbonImmutable::parse($march)->addDay()));
        }
    }

    public function test_daily_generation_is_idempotent_and_preserves_amounts_after_amortization(): void
    {
        $this->travelTo(CarbonImmutable::parse('2027-01-31'));
        $pawn = $this->pawn();
        $service = app(PawnService::class);
        $this->travelTo(CarbonImmutable::parse('2027-03-01'));
        $this->artisan('pawns:interests')->assertSuccessful();
        $this->artisan('pawns:interests')->assertSuccessful();
        $this->assertSame('200.00', $service->statement($pawn)['interest_due']);
        $this->assertSame('2027-03-16', $service->statement($pawn)['forfeitable_on']);
        $this->assertCount(2, $pawn->interests);
        $this->assertSame('2027-03-01', $pawn->interests->last()->start_date->toDateString());
        $first = $service->pay($pawn, 1, 0, $this->register);
        $this->assertSame(1, $first->interests()->sole()->period_number);
        $this->assertSame('100.00', $service->statement($pawn->fresh())['interest_due']);
        $service->pay($pawn, 1, 30000, $this->register);

        $this->travelTo(CarbonImmutable::parse('2027-04-01'));
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->has('interests', 3)->where('interests.0.interest_amount', '70.00')
            ->where('interests.0.receipt', null)->where('interests.2.receipt', $first->number));
        $this->assertSame(['100.00', '100.00', '70.00'], $pawn->interests()->pluck('interest_amount')->all());
        $this->assertSame(950000, $this->register->balanceCents());
    }

    public function test_adjustment_updates_statement_list_and_receipt_without_moving_cash_until_collection(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-09'));
        app(PawnInterestSchedule::class)->refresh($pawn);
        $url = route('admin.pawns.interests.adjust', [$pawn, 1]);
        $data = ['amount' => '72.35', 'reason' => 'Descuento autorizado', 'expected_version' => 0];
        $this->post($url, $data)->assertForbidden();
        $user = auth()->user();
        $user->givePermissionTo('empenos.ajustar_interes', 'reportes.ver');
        $this->post($url, $data)->assertSessionHasNoErrors();
        $this->post($url, [...$data, 'amount' => 60])->assertSessionHasErrors('pawn');
        $this->assertSame(900000, $this->register->balanceCents());
        $this->assertSame(0, $pawn->payments()->count());
        $this->assertSame($pawn->due_date->toDateString(), $pawn->fresh()->due_date->toDateString());
        $this->assertDatabaseHas('pawn_interest_adjustments', [
            'previous_amount' => '100.00', 'new_amount' => '72.35', 'reason' => $data['reason'],
            'registerUser_id' => $user->id, 'registerRole' => 'Cajero',
        ]);

        $this->get(route('admin.pawns.index'))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('pawns.data.0.interest_due', '172.35'));
        $this->get(route('admin.reports.index', ['report' => 'pawns']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('data.rows.0.interest_due', '172.35'));
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('statement.interest_due', '172.35')->where('statement.redemption_amount', '1172.35')
            ->where('interests.1.original_amount', '100.00')->where('interests.1.interest_amount', '72.35')
            ->where('interests.1.adjustments.0.author', $user->name)->where('interests.1.adjustments.0.reason', $data['reason']));
        $paymentUrl = route('admin.pawns.pay', $pawn);
        $this->post($paymentUrl, ['months' => 1, 'expected_interest' => '100.00'])->assertSessionHasErrors('pawn');
        $this->assertSame(900000, $this->register->balanceCents());
        $this->post($paymentUrl, ['months' => 1, 'expected_interest' => '72.35'])->assertSessionHasNoErrors();
        $this->assertSame('72.35', $pawn->payments()->sole()->interest_amount);
        $this->assertSame(907235, $this->register->balanceCents());
        $this->post($url, [...$data, 'amount' => '100', 'expected_version' => 1])->assertSessionHasErrors('pawn');

        $this->travelTo(CarbonImmutable::parse('2027-02-09'));
        $this->assertSame('200.00', app(PawnService::class)->statement($pawn->fresh())['interest_due']);
        app(PawnInterestSchedule::class)->refresh($pawn);
        $this->assertSame(['72.35', '100.00', '100.00'], $pawn->interests()->pluck('interest_amount')->all());
    }

    public function test_waiver_can_be_restored_until_redeemed_and_never_issues_an_empty_receipt(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2026-12-09'));
        app(PawnInterestSchedule::class)->refresh($pawn);
        auth()->user()->givePermissionTo('empenos.ajustar_interes');
        $url = route('admin.pawns.interests.adjust', [$pawn, 1]);
        $data = ['amount' => 0, 'reason' => 'Condonación autorizada', 'expected_version' => 0];
        $this->post($url, $data)->assertSessionHasNoErrors();
        $this->post($url, [...$data, 'amount' => '100.01', 'expected_version' => 1])->assertSessionHasErrors('amount');
        $this->post($url, [...$data, 'amount' => '100', 'reason' => 'Restaurar el importe original', 'expected_version' => 1])->assertSessionHasNoErrors();
        $this->assertSame('1100.00', app(PawnService::class)->statement($pawn)['redemption_amount']);
        $this->post($url, [...$data, 'expected_version' => 2])->assertSessionHasNoErrors();
        $this->assertSame('1000.00', app(PawnService::class)->statement($pawn)['redemption_amount']);
        $this->post(route('admin.pawns.pay', $pawn), ['months' => 1])->assertSessionHasErrors('months');
        $this->assertSame(0, $pawn->payments()->count());
        $payment = app(PawnService::class)->pay($pawn, 1, 100000, $this->register);
        $this->assertSame('0.00', $payment->interest_amount);
        $this->assertSame('1000.00', $payment->amount);
        $this->assertSame(1000000, $this->register->balanceCents());
        $this->assertSame(PawnStatus::Redeemed, $pawn->fresh()->status);
        $this->post($url, [...$data, 'amount' => 100, 'expected_version' => 3])->assertSessionHasErrors('pawn');
        $this->assertCount(3, $payment->interests()->sole()->adjustments);
    }

    public function test_interest_adjustment_requires_fifteen_letters_including_accented_letters(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2026-12-09'));
        app(PawnInterestSchedule::class)->refresh($pawn);
        auth()->user()->givePermissionTo('empenos.ajustar_interes');
        $url = route('admin.pawns.interests.adjust', [$pawn, 1]);
        $data = ['amount' => 50, 'expected_version' => 0];

        $this->post($url, [...$data, 'reason' => 'Ajuste de cuotas 123!'])->assertSessionHasErrors('reason');
        $this->assertDatabaseCount('pawn_interest_adjustments', 0);

        $this->post($url, [...$data, 'reason' => 'Ajuste de interés'])->assertSessionHasNoErrors();
        $this->assertSame('Ajuste de interés', $pawn->interests()->sole()->adjustments()->sole()->reason);
    }

    public function test_adjustments_require_generated_unpaid_month_reason_version_and_valid_amount(): void
    {
        $pawn = $this->pawn();
        auth()->user()->givePermissionTo('empenos.ajustar_interes');
        $url = route('admin.pawns.interests.adjust', [$pawn, 1]);
        $data = ['amount' => '50', 'reason' => 'Descuento autorizado', 'expected_version' => 0];
        $this->post($url, $data)->assertSessionHasErrors('pawn');
        $this->travelTo(CarbonImmutable::parse('2026-12-09'));
        app(PawnInterestSchedule::class)->refresh($pawn);
        $this->post(route('admin.pawns.interests.adjust', [$pawn, 2]), $data)->assertSessionHasErrors('pawn');
        $this->post($url, ['amount' => 50, 'reason' => '  '])->assertSessionHasErrors(['reason', 'expected_version']);
        foreach (['-1', '1.123', '100', '100.01', 'abc', '1e1', ''] as $invalid) {
            $this->post($url, [...$data, 'amount' => $invalid])->assertSessionHasErrors('amount');
        }
        $this->assertDatabaseCount('pawn_interest_adjustments', 0);
        $this->assertSame('100.00', $pawn->interests()->sole()->interest_amount);
    }

    public function test_waived_periods_do_not_block_collection_or_allow_more_than_24_charged_months(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2028-12-09'));
        app(PawnInterestSchedule::class)->refresh($pawn);
        $url = route('admin.pawns.pay', $pawn);
        $this->post($url, ['months' => 25])->assertSessionHasErrors('months');
        $service = app(PawnService::class);
        for ($month = 1; $month <= 24; $month++) {
            $service->adjustInterest($pawn, $month, 0, 'Condonación autorizada', 0);
        }
        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('statement.payment_month_limit', 25)->where('statement.interest_due', '100.00'));
        $this->post($url, ['months' => 26])->assertSessionHasErrors('months');
        $this->post($url, ['months' => 25, 'expected_interest' => 100])->assertSessionHasNoErrors();
        $this->assertCount(25, $pawn->payments()->sole()->interests);
        $this->assertSame(910000, $this->register->balanceCents());
    }

    public function test_collecting_selected_periods_and_redeeming_the_rest_rejects_stale_submissions(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-02-09'));
        $url = route('admin.pawns.pay', $pawn);
        $selection = ['months' => 2, 'expected_coverage' => '2026-12-08', 'expected_balance' => '1000.00'];
        $this->post($url, $selection)->assertSessionHasNoErrors()->assertSessionHas('receipt');
        $this->assertSame([1, 2], $pawn->payments()->sole()->interests()->pluck('period_number')->all());
        $this->post($url, $selection)->assertSessionHasErrors('pawn');
        $this->assertSame(920000, $this->register->balanceCents());

        $redemption = ['months' => 1, 'principal_amount' => '1000', 'expected_coverage' => '2027-02-08'];
        $this->post($url, $redemption + ['expected_balance' => '900'])->assertSessionHasErrors('pawn');
        $this->post($url, $redemption + ['expected_balance' => '1000'])->assertSessionHasNoErrors()->assertSessionHas('receipt');
        $this->assertSame(PawnStatus::Redeemed, $pawn->fresh()->status);
        $this->assertSame(PawnItemStatus::Returned, $pawn->items()->sole()->status);
        $this->assertSame(2, $pawn->payments()->count());
        $this->assertSame(1030000, $this->register->balanceCents());
    }

    public function test_interest_generation_stops_at_redemption_and_forfeiture(): void
    {
        $service = app(PawnService::class);
        $redeemed = $this->pawn();
        $forfeited = $this->pawn();
        $service->pay($redeemed, 1, 100000, $this->register);
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $service->forfeit($forfeited);
        $this->travelTo(CarbonImmutable::parse('2027-08-01'));
        $this->artisan('pawns:interests --history')->assertSuccessful();
        $this->assertSame(1, $redeemed->interests()->count());
        $this->assertSame(2, $forfeited->interests()->count());
    }

    public function test_legacy_receipts_restore_coverage_without_reposting_money(): void
    {
        $this->travelTo(CarbonImmutable::parse('2027-01-31'));
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-03-29'));
        $pawn->update(['interest_paid_until' => '2027-03-28', 'due_date' => '2027-04-28', 'principal_balance' => '700']);
        $payment = $pawn->payments()->create([
            'number' => 'PE-000001', 'cash_register_id' => $this->register->id,
            'type' => PawnPaymentType::Amortization, 'months_paid' => 2,
            'interest_amount' => '200', 'principal_amount' => '300', 'amount' => '500',
            'interest_paid_until' => '2027-03-28', 'paid_at' => now(),
        ]);

        $this->artisan('pawns:interests --history')->assertSuccessful();
        $this->assertSame('2027-03-31', $pawn->fresh()->interest_paid_until->toDateString());
        $this->assertSame('2027-04-30', $pawn->fresh()->due_date->toDateString());
        $this->assertSame(['1000.00', '1000.00'], $payment->interests()->pluck('principal_balance')->all());
        $this->assertSame('2027-03-28', $payment->fresh()->interest_paid_until->toDateString());
        $this->assertSame(900000, $this->register->balanceCents());
    }

    public function test_each_started_month_is_charged_as_a_full_month()
    {
        $pawn = $this->pawn();
        $service = app(PawnService::class);

        $this->assertSame(1, $service->monthsDue($pawn, CarbonImmutable::parse('2026-12-10')));
        $this->assertSame(1, $service->monthsDue($pawn, CarbonImmutable::parse('2027-01-08')));
        $this->assertSame(2, $service->monthsDue($pawn, CarbonImmutable::parse('2027-01-09')));
        $this->assertSame('100.00', $service->statement($pawn, CarbonImmutable::parse('2026-12-10'))['interest_due']);
    }

    public function test_paying_interest_renews_the_due_date()
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-08 10:00'));

        $payment = app(PawnService::class)->pay($pawn, 1, 0, $this->register);

        $pawn->refresh();
        $this->assertSame(PawnPaymentType::Interest, $payment->type);
        $this->assertSame('2027-01-08', $pawn->interest_paid_until->toDateString());
        $this->assertSame('2027-02-08', $pawn->due_date->toDateString());
        $this->assertSame(910000, $this->register->balanceCents());
    }

    public function test_paying_capital_requires_the_interest_to_be_up_to_date()
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-20 10:00'));

        $this->expectException(ValidationException::class);
        app(PawnService::class)->pay($pawn, 1, 50000, $this->register);
    }

    public function test_amortizing_lowers_the_next_interest()
    {
        $pawn = $this->pawn();
        app(PawnService::class)->pay($pawn, 1, 50000, $this->register);

        $pawn->refresh();
        $this->assertSame('500.00', $pawn->principal_balance);
        $this->assertSame('50.00', app(PawnService::class)->statement($pawn)['monthly_interest']);
    }

    public function test_redeeming_pays_everything_and_returns_the_items()
    {
        $pawn = $this->pawn();

        // El mismo día igual se cobra un mes: 1000 + 100
        $this->assertSame('1100.00', app(PawnService::class)->statement($pawn)['redemption_amount']);
        $payment = app(PawnService::class)->pay($pawn, 1, 100000, $this->register);

        $this->assertSame(PawnPaymentType::Redemption, $payment->type);
        $this->assertSame(PawnStatus::Redeemed, $pawn->fresh()->status);
        $this->assertSame(PawnItemStatus::Returned, $pawn->items()->first()->status);
        $this->assertSame(1010000, $this->register->balanceCents());
    }

    public function test_transfer_uses_each_sale_price_without_changing_valuations_cost_or_cash(): void
    {
        $customer = Customer::factory()->create();
        $data = $this->registration($customer);
        $pawn = app(PawnService::class)->importApproved($customer, $data['items'], $data, $this->register);
        [$phone, $rings] = $pawn->items()->orderBy('id')->get();
        $this->travelTo(CarbonImmutable::parse('2027-03-15'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        $response = $this->post(route('admin.pawns.forfeit', $pawn), [
            'sale_prices' => [$rings->id => '799', $phone->id => '450'],
        ]);

        $response->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(PawnStatus::Forfeited, $pawn->fresh()->status);
        $this->assertDatabaseCount('inventory_items', 2);
        $this->assertDatabaseHas('inventory_items', ['pawn_item_id' => $phone->id, 'origin' => 'pawn', 'sale_price' => '450', 'cost' => '356.14']);
        $this->assertDatabaseHas('inventory_items', ['pawn_item_id' => $rings->id, 'origin' => 'pawn', 'sale_price' => '799', 'cost' => '455.86']);
        $this->assertSame('500.00', $phone->fresh()->appraised_value);
        $this->assertSame('640.00', $rings->fresh()->appraised_value);
        $this->assertSame(918800, $this->register->balanceCents());
    }

    #[TestWith(['0'])]
    #[TestWith(['-10'])]
    #[TestWith(['+10'])]
    #[TestWith(['100.25'])]
    #[TestWith(['100,25'])]
    #[TestWith(['1e3'])]
    #[TestWith(['abc'])]
    #[TestWith(['1000000000000'])]
    #[TestWith([''])]
    public function test_an_invalid_sale_price_keeps_the_pawn_in_custody(string $price): void
    {
        $pawn = $this->pawn();
        $item = $pawn->items()->sole();
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        $response = $this->post(route('admin.pawns.forfeit', $pawn), ['sale_prices' => [$item->id => $price]]);

        $response->assertSessionHasErrors("sale_prices.{$item->id}");
        $this->assertSame(PawnStatus::Active, $pawn->fresh()->status);
        $this->assertSame(PawnItemStatus::InCustody, $item->fresh()->status);
        $this->assertDatabaseCount('inventory_items', 0);
    }

    public function test_a_missing_sale_price_prevents_the_entire_transfer(): void
    {
        $customer = Customer::factory()->create();
        $data = $this->registration($customer);
        $pawn = app(PawnService::class)->importApproved($customer, $data['items'], $data, $this->register);
        $this->travelTo(CarbonImmutable::parse('2027-03-15'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        $response = $this->post(route('admin.pawns.forfeit', $pawn), ['sale_prices' => [$pawn->items()->first()->id => '450']]);

        $response->assertSessionHasErrors('sale_prices');
        $this->assertSame(PawnStatus::Active, $pawn->fresh()->status);
        $this->assertDatabaseCount('inventory_items', 0);
    }

    public function test_transfer_rejects_a_price_for_another_pawns_item(): void
    {
        $pawn = $this->pawn();
        $other = $this->pawn()->items()->sole();
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        $response = $this->post(route('admin.pawns.forfeit', $pawn), ['sale_prices' => [$other->id => '1500']]);

        $response->assertSessionHasErrors('sale_prices');
        $this->assertSame(PawnStatus::Active, $pawn->fresh()->status);
        $this->assertDatabaseCount('inventory_items', 0);
    }

    public function test_transfer_without_inventory_edit_permission_only_allows_the_appraisal_price(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $user = User::factory()->withRole('Cajero')->create();
        $user->givePermissionTo('empenos.adjudicar');
        $this->actingAs($user);
        $url = route('admin.pawns.forfeit', $pawn);

        $this->post($url, ['sale_prices' => [$pawn->items()->sole()->id => '1500']])->assertForbidden();
        $this->assertDatabaseCount('inventory_items', 0);

        $this->post($url)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('2000.00', InventoryItem::sole()->sale_price);
    }

    public function test_a_fractional_appraisal_suggests_a_whole_sale_price_and_keeps_the_original_value(): void
    {
        $pawn = app(PawnService::class)->importApproved(Customer::factory()->create(), [[
            'pawn_category_id' => PawnCategory::factory()->create()->id,
            'description' => 'Celular',
            'appraised_value' => '2000.50',
        ]], ['principal' => '1000', 'term_months' => 1], $this->register);
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());

        $this->get(route('admin.pawns.show', $pawn))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('items.0.suggested_sale_price', 2001)
            ->where('items.0.appraised_value', '2000.50'));
        $this->post(route('admin.pawns.forfeit', $pawn))->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame('2001.00', InventoryItem::sole()->sale_price);
        $this->assertSame('2000.50', $pawn->items()->sole()->appraised_value);
    }

    public function test_inventory_price_changes_require_positive_whole_bolivianos(): void
    {
        $pawn = $this->pawn();
        $this->travelTo(CarbonImmutable::parse('2027-01-24'));
        $this->actingAs(User::factory()->withRole('Gerente')->create());
        app(PawnService::class)->forfeit($pawn);
        $item = InventoryItem::sole();
        $url = route('admin.inventory.update', $item);

        $this->put($url, ['sale_price' => '12.50'])->assertSessionHasErrors('sale_price');
        $this->assertSame('2000.00', $item->fresh()->sale_price);

        $this->put($url, ['sale_price' => 1])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('1.00', $item->fresh()->sale_price);
    }

    public function test_an_expired_pawn_is_forfeited_to_the_inventory_and_can_be_sold()
    {
        $pawn = $this->pawn();

        // Vence el 08/01 + 15 días de gracia → se puede adjudicar desde el 24/01
        $this->travelTo(CarbonImmutable::parse('2027-01-23 10:00'));
        $this->assertFalse(app(PawnService::class)->statement($pawn)['is_expired']);
        $this->travelTo(CarbonImmutable::parse('2027-01-24 10:00'));
        $this->assertSame(1, Pawn::expired()->count());

        app(PawnService::class)->forfeit($pawn);

        $item = InventoryItem::first();
        $this->assertSame(PawnStatus::Forfeited, $pawn->fresh()->status);
        $this->assertSame('1000.00', $item->cost);
        $this->assertSame('2000.00', $item->sale_price);

        $sale = app(SaleService::class)->sell([$item->code], ['buyer_name' => 'Juan', 'discount' => '100'], $this->register);
        $this->assertSame('1900.00', $sale->total);
        $this->assertSame(InventoryStatus::Sold, $item->fresh()->status);
        $this->assertSame(1090000, $this->register->balanceCents());
    }

    public function test_a_silver_item_keeps_its_weight_and_purity_but_no_karat()
    {
        $pawn = app(PawnService::class)->importApproved(Customer::factory()->create(), [[
            'pawn_category_id' => PawnCategory::factory()->silver()->create()->id,
            'description' => 'Anillo de plata',
            'weight_grams' => 8,
            'karat' => 18,
            'silver_purity' => 925,
            'appraised_value' => '200',
        ]], ['principal' => '100', 'term_months' => 1], $this->register);

        $item = $pawn->items()->first();
        $this->assertSame('8.00', $item->weight_grams);
        $this->assertSame(925, $item->silver_purity);
        $this->assertNull($item->karat);
    }

    public function test_a_silver_item_without_purity_is_rejected()
    {
        $this->post(route('admin.pawns.store'), [
            'customer' => Customer::factory()->create()->code,
            'principal' => '100',
            'term_months' => 1,
            'items' => [[
                'pawn_category_id' => PawnCategory::factory()->silver()->create()->id,
                'description' => 'Anillo de plata',
                'weight_grams' => 8,
                'appraised_value' => '200',
                'loan_amount' => '100',
            ]],
        ])->assertSessionHasErrors('items.0.weight_grams');

        $this->assertSame(0, Pawn::count());
    }

    public function test_a_gold_karat_missing_from_the_configuration_is_rejected()
    {
        Setting::put('gold_prices', ['18' => 320]);

        $this->post(route('admin.pawns.store'), [
            'customer' => Customer::factory()->create()->code,
            'principal' => '100',
            'term_months' => 1,
            'items' => [[
                'pawn_category_id' => PawnCategory::factory()->jewelry()->create()->id,
                'description' => 'Anillo de oro',
                'weight_grams' => 3,
                'karat' => 14,
                'appraised_value' => '500',
            ]],
        ])->assertSessionHasErrors('items.0.karat');
    }

    public function test_a_pawn_registered_late_counts_interest_and_due_date_from_its_loan_date()
    {
        $pawn = app(PawnService::class)->importApproved(Customer::factory()->create(), [[
            'pawn_category_id' => PawnCategory::factory()->create()->id,
            'description' => 'Samsung A54',
            'appraised_value' => '2000',
        ]], ['principal' => '1000', 'term_months' => 1, 'disbursed_at' => '2026-10-20'], $this->register);

        $this->assertSame('2026-10-20', $pawn->disbursed_at->toDateString());
        $this->assertSame('2026-11-20', $pawn->due_date->toDateString());
        $this->assertSame(2, app(PawnService::class)->monthsDue($pawn, CarbonImmutable::today()));
        $this->assertSame(900000, $this->register->balanceCents());
    }

    #[TestWith(['2026-12-09', 'La fecha del empeño no puede ser futura.'])]
    #[TestWith(['2026-02-29', 'El campo fecha del empeño debe coincidir con el formato Y-m-d.'])]
    #[TestWith(['', 'El campo fecha del empeño es obligatorio.'])]
    public function test_registration_rejects_invalid_pawn_dates(string $date, string $message): void
    {
        $data = $this->registration(Customer::factory()->create()) + ['disbursed_at' => $date];

        $this->post(route('admin.pawns.store'), $data)->assertSessionHasErrors(['disbursed_at' => $message]);

        $this->assertDatabaseCount('pawns', 0);
    }

    public function test_editing_the_date_rejects_tomorrow_and_approval_uses_the_last_saved_date(): void
    {
        $data = $this->registration(Customer::factory()->create());
        $this->post(route('admin.pawns.store'), $data + ['disbursed_at' => '2026-12-08'])->assertSessionHasNoErrors();
        $pawn = Pawn::sole();
        $edit = route('admin.pawns.update', $pawn);
        $this->put($edit, $data + ['draft_version' => 1, 'disbursed_at' => '2026-12-09'])
            ->assertSessionHasErrors(['disbursed_at' => 'La fecha del empeño no puede ser futura.']);
        $this->assertSame('2026-12-08', $pawn->fresh()->proposed_date->toDateString());
        $this->put($edit, $data + ['draft_version' => 1, 'disbursed_at' => '2026-10-31'])->assertSessionHasNoErrors();

        $this->post(route('admin.pawns.approve', $pawn), ['draft_version' => 2])->assertSessionHasNoErrors();

        $this->assertSame('2026-10-31', $pawn->fresh()->disbursed_at->toDateString());
        $this->assertDatabaseCount('pawn_interests', 2);
    }

    public function test_approval_rechecks_the_pending_date_before_disbursement(): void
    {
        $data = $this->registration(Customer::factory()->create()) + ['disbursed_at' => '2026-12-08'];
        $this->post(route('admin.pawns.store'), $data)->assertSessionHasNoErrors();
        $this->travelTo(CarbonImmutable::parse('2026-12-07 23:59'));

        $this->post(route('admin.pawns.approve', Pawn::sole()), ['draft_version' => 1])
            ->assertSessionHasErrors(['pawn' => 'La fecha del empeño no puede ser futura. Editá el pendiente.']);

        $this->assertSame(PawnStatus::Pending, Pawn::sole()->status);
        $this->assertSame(1000000, $this->register->balanceCents());
        $this->assertDatabaseCount('pawn_contracts', 0);
        $this->assertDatabaseCount('pawn_interests', 0);
    }

    /** Celular Bs 300 al 10 % (30) + anillo Bs 512 al 8 % (40,96): el interés mensual es 70,96, no la tasa más alta. */
    public function test_each_item_earns_the_interest_of_its_own_category()
    {
        $phone = PawnCategory::factory()->create(['monthly_interest_rate' => 10]);
        $ring = PawnCategory::factory()->create(['monthly_interest_rate' => 8]);

        $pawn = app(PawnService::class)->importApproved(Customer::factory()->create(), [
            ['pawn_category_id' => $phone->id, 'description' => 'Samsung A54', 'appraised_value' => '500', 'loan_amount' => '300'],
            ['pawn_category_id' => $ring->id, 'description' => 'Anillo', 'appraised_value' => '640', 'loan_amount' => '512'],
        ], ['term_months' => 1], $this->register);

        $this->assertSame('812.00', $pawn->principal);
        $this->assertSame(7096, app(PawnService::class)->monthlyInterestCents($pawn));
        $this->assertSame(['300.00', '512.00'], $pawn->items()->orderBy('id')->pluck('loan_amount')->all());
        $this->assertSame(['10.00', '8.00'], $pawn->items()->orderBy('id')->pluck('monthly_interest_rate')->all());
    }

    public function test_an_item_keeps_its_interest_rate_when_the_category_changes_later()
    {
        $pawn = $this->pawn();
        $item = $pawn->items()->first();

        $item->category->update(['monthly_interest_rate' => 15]);

        $this->assertSame('10.00', $item->fresh()->monthly_interest_rate);
    }

    public function test_an_item_cannot_lend_more_than_its_own_appraisal()
    {
        $category = PawnCategory::factory()->create();

        try {
            app(PawnService::class)->importApproved(Customer::factory()->create(), [
                ['pawn_category_id' => $category->id, 'description' => 'Celular', 'appraised_value' => '500', 'loan_amount' => '600'],
                ['pawn_category_id' => $category->id, 'description' => 'Tablet', 'appraised_value' => '900', 'loan_amount' => '100'],
            ], ['term_months' => 1], $this->register);
            $this->fail('Debió rechazar el préstamo de la prenda.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items.0.loan_amount', $exception->errors());
        }
    }
}
