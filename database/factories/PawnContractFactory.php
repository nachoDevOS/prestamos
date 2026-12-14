<?php

namespace Database\Factories;

use App\Models\PawnContract;
use Dompdf\Dompdf;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PawnContract>
 */
class PawnContractFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $document = new Dompdf;
        $document->loadHtml('<p>Contrato de prueba</p>');
        $document->render();
        $pdf = $document->output();

        return ['pdf_base64' => base64_encode($pdf), 'sha256' => hash('sha256', $pdf)];
    }
}
