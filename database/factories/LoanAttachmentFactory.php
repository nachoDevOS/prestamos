<?php

namespace Database\Factories;

use App\Models\LoanAttachment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Adjunto de prueba. Se asocia con ->for($loan).
 *
 * @extends Factory<LoanAttachment>
 */
class LoanAttachmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'disk' => config('filesystems.default'),
            'path' => 'loans/'.fake()->uuid().'.pdf',
            'original_name' => 'documento.pdf',
            'mime_type' => 'application/pdf',
            'size' => fake()->numberBetween(1000, 500000),
        ];
    }
}
