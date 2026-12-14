<?php

namespace Database\Factories;

use App\Models\PawnInterestAdjustment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PawnInterestAdjustment>
 */
class PawnInterestAdjustmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'previous_amount' => '100.00',
            'new_amount' => '80.00',
            'reason' => 'Descuento autorizado',
        ];
    }
}
