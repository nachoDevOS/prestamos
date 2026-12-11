<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cada prenda guarda el % de interés mensual de su categoría al momento del empeño:
 * si después se cambia la tasa de la categoría, el empeño ya registrado no cambia.
 * Las prendas que ya existían toman la tasa actual de su categoría.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pawn_items', function (Blueprint $table) {
            $table->decimal('monthly_interest_rate', 6, 2)->nullable()->after('loan_amount');
        });

        foreach (DB::table('pawn_categories')->get(['id', 'monthly_interest_rate']) as $category) {
            DB::table('pawn_items')
                ->where('pawn_category_id', $category->id)
                ->whereNull('monthly_interest_rate')
                ->update(['monthly_interest_rate' => $category->monthly_interest_rate]);
        }
    }

    public function down(): void
    {
        Schema::table('pawn_items', function (Blueprint $table) {
            $table->dropColumn('monthly_interest_rate');
        });
    }
};
