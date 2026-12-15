<?php

namespace Database\Factories;

use App\Enums\LateFeeType;
use App\Models\LoanProduct;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LoanProduct>
 */
class LoanProductFactory extends Factory
{
    /**
     * Por defecto: plazo sugerido 24 días de cobro al 20 %, cobra de lunes a sábado y no en feriados, mora Bs 2 por día con 1 día de gracia.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Comerciante',
            'description' => 'Negocios con venta diaria.',
            'interest_rate' => 20,
            'min_amount' => 100,
            'max_amount' => 20000,
            'default_term_days' => 24,
            'collection_weekdays' => [1, 2, 3, 4, 5, 6],
            'skip_holidays' => true,
            'late_fee_type' => LateFeeType::Fixed,
            'late_fee_value' => 2,
            'grace_days' => 1,
            'is_active' => true,
        ];
    }

    /** Plazo más largo (48 días de cobro ≈ 8 semanas) al 15 %, mora en porcentaje. */
    public function longTerm(): static
    {
        return $this->state(fn () => [
            'name' => 'Emprendedor',
            'interest_rate' => 15,
            'default_term_days' => 48,
            'late_fee_type' => LateFeeType::Percent,
            'late_fee_value' => 1,
            'grace_days' => 2,
        ]);
    }

    /** Tipo "Sin mora": las cuotas atrasadas no generan recargo. */
    public function withoutLateFee(): static
    {
        return $this->state(fn () => ['late_fee_type' => LateFeeType::None, 'late_fee_value' => 0, 'grace_days' => 0]);
    }
}
