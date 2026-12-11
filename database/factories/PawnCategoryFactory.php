<?php

namespace Database\Factories;

use App\Enums\PawnCategoryKind;
use App\Models\PawnCategory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PawnCategory>
 */
class PawnCategoryFactory extends Factory
{
    /**
     * Por defecto: electrónicos al 10 % mensual, se presta hasta el 60 % del avalúo, 15 días de gracia.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Celulares y tablets',
            'kind' => PawnCategoryKind::Electronics,
            'monthly_interest_rate' => 10,
            'loan_to_value' => 60,
            'grace_days' => 15,
            'features' => ['Marca', 'Modelo', 'IMEI / Serie', 'Estado'],
            'is_active' => true,
        ];
    }

    public function jewelry(): static
    {
        return $this->state(fn () => [
            'name' => 'Joyas de oro',
            'kind' => PawnCategoryKind::Jewelry,
            'monthly_interest_rate' => 8,
            'loan_to_value' => 80,
            'grace_days' => 30,
            'features' => ['Tipo de joya', 'Piedras'],
        ]);
    }

    public function silver(): static
    {
        return $this->state(fn () => [
            'name' => 'Joyas de plata',
            'kind' => PawnCategoryKind::Silver,
            'monthly_interest_rate' => 8,
            'loan_to_value' => 60,
            'grace_days' => 30,
            'features' => ['Tipo de joya', 'Piedras'],
        ]);
    }

    public function vehicle(): static
    {
        return $this->state(fn () => [
            'name' => 'Motocicletas',
            'kind' => PawnCategoryKind::Vehicle,
            'monthly_interest_rate' => 7,
            'loan_to_value' => 50,
            'grace_days' => 30,
            'features' => ['Marca', 'Modelo', 'Año', 'Placa', 'Chasis', 'Motor', 'Custodia (física o solo documentos)'],
        ]);
    }
}
