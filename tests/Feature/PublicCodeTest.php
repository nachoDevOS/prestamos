<?php

namespace Tests\Feature;

use App\Models\Code;
use App\Models\Customer;
use App\Models\User;
use App\Services\CashRegisterService;
use Database\Seeders\CodeSeeder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class PublicCodeTest extends TestCase
{
    use RefreshDatabase;

    public function test_each_module_resolves_only_its_own_codes(): void
    {
        $cashier = User::factory()->withRole('Cajero')->create();
        $this->actingAs($cashier);
        $customer = Customer::factory()->create();
        $register = app(CashRegisterService::class)->open($cashier, 10000);

        $this->assertNotSame($customer->code, $register->code);
        $this->assertTrue(Code::where('code', $customer->code)->sole()->codeable->is($customer));
        $this->assertTrue(Code::where('code', $register->code)->sole()->codeable->is($register));
        $this->assertSame($cashier->id, $customer->publicCode->registerUser_id);
        $this->assertArrayNotHasKey('public_code', $customer->fresh()->toArray());
        $this->get(route('admin.customers.show', $register->code))->assertNotFound();
        $this->assertTrue(Validator::make(['customer' => $register->code], ['customer' => Customer::publicCodeRule()])->fails());
    }

    public function test_a_deleted_customer_keeps_the_same_code_after_restoration(): void
    {
        $user = User::factory()->withRole('Administrador')->create();
        $this->actingAs($user);
        $customer = Customer::factory()->create();
        $url = route('admin.customers.show', $customer);
        $code = $customer->code;

        $customer->delete();

        $this->assertSoftDeleted('code', ['code' => $code, 'deleteUser_id' => $user->id]);
        $this->get($url)->assertNotFound();
        $deleted = Customer::onlyTrashed()->sole();
        $this->assertSame($code, $deleted->code);
        $deleted->restore();
        $this->assertSame($code, Code::sole()->code);
        $this->assertNull(Code::sole()->deleteUser_id);
        $this->get($url)->assertOk();
    }

    public function test_a_deleted_code_cannot_be_reused_by_another_module(): void
    {
        $customer = Customer::factory()->create();
        $customer->delete();

        $this->expectException(UniqueConstraintViolationException::class);
        Code::factory()->create(['code' => $customer->code]);
    }

    public function test_an_owner_cannot_have_two_public_codes(): void
    {
        $customer = Customer::factory()->create();

        $this->expectException(UniqueConstraintViolationException::class);
        $customer->publicCode()->create(['code' => Code::generate()]);
    }

    public function test_seeding_completes_imported_records_without_changing_existing_urls(): void
    {
        $customer = Customer::factory()->create();
        $code = $customer->code;
        Customer::query()->insert(Customer::factory()->make(['ci' => '101', 'short_code' => 'AP-101'])->getAttributes());

        $this->seed(CodeSeeder::class);

        $this->assertSame($code, $customer->fresh()->code);
        $this->assertSame(16, strlen(Customer::where('ci', '101')->sole()->code));
    }
}
