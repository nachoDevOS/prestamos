<?php

namespace Database\Factories;

use App\Models\CollectionRoute;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CollectionRoute>
 */
class CollectionRouteFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Ruta '.fake()->unique()->randomElement(['Centro', 'Norte', 'Sur', 'Mercado', 'Pompeya', 'San Antonio', 'Fátima', 'Nueva Trinidad']),
            'color' => fake()->randomElement(['#0D6EFD', '#16A34A', '#DC2626', '#9333EA', '#EA580C', '#0891B2']),
            'description' => null,
            'collector_id' => null,
            'is_active' => true,
        ];
    }
}
