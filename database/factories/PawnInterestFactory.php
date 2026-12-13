<?php

namespace Database\Factories;

use App\Models\PawnInterest;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PawnInterest> */
class PawnInterestFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'period_number' => 1,
            'start_date' => today()->addDay(),
            'end_date' => today()->addMonthNoOverflow(),
            'principal_balance' => '1000.00',
            'interest_rate' => '10.0000',
            'interest_amount' => '100.00',
        ];
    }
}
