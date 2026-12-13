<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

class PawnInterestSeeder extends Seeder
{
    public function run(): void
    {
        Artisan::call('pawns:interests', ['--history' => true]);
    }
}
