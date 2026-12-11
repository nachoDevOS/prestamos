<?php

namespace Tests\Feature\Lending;

use App\Models\Setting;
use App\Models\User;
use App\Support\PermissionCatalog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Precio del oro y de la plata en Configuración: quilatajes y leyes se agregan o quitan desde la pantalla,
 * dentro del rango de config('lending.metal_grades').
 */
class MetalPricesSettingTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $goldPrices
     * @param  array<string, mixed>  $silverPrices
     */
    private function saveSettings(array $goldPrices, array $silverPrices = ['925' => 12]): TestResponse
    {
        $admin = User::factory()->withRole(PermissionCatalog::superAdmin())->create();

        return $this->actingAs($admin)->put(route('admin.configuration.update'), [
            'company_name' => 'Casa de empeño',
            'geofence_meters' => 300,
            'gold_prices' => $goldPrices,
            'silver_prices' => $silverPrices,
        ]);
    }

    public function test_karats_and_purities_can_be_added_and_removed()
    {
        $this->saveSettings(['24' => 430, '9' => 120, '18' => ''], ['800' => 9, '925' => 12.5])->assertSessionHasNoErrors();

        Setting::flush();

        $this->assertEquals(['9' => 120, '18' => null, '24' => 430], Setting::goldPrices());
        $this->assertEquals(['800' => 9, '925' => 12.5], Setting::silverPrices());
    }

    public function test_grades_outside_the_allowed_range_are_rejected()
    {
        $this->saveSettings(['18' => 320, '30' => 100])->assertSessionHasErrors('gold_prices');
        $this->saveSettings(['18' => 320], ['50' => 3])->assertSessionHasErrors('silver_prices');
    }
}
