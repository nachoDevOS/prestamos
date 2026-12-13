<?php

namespace Database\Seeders;

use App\Models\CashRegister;
use App\Models\Code;
use App\Models\CollectorSettlement;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Pawn;
use App\Models\PawnPayment;
use App\Models\Sale;
use Illuminate\Database\Seeder;

/** Completa códigos de registros importados sin Eloquent, sin reemplazar los existentes. */
class CodeSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([Customer::class, Loan::class, LoanPayment::class, Pawn::class, PawnPayment::class,
            CashRegister::class, CollectorSettlement::class, InventoryItem::class, Sale::class] as $model) {
            foreach ($model::without('publicCode')->doesntHave('publicCode')->lazyById() as $owner) {
                $owner->publicCode()->create(['code' => Code::generate()]);
            }
        }
    }
}
