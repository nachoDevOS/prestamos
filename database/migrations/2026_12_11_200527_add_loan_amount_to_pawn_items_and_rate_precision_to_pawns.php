<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cada prenda guarda cuánto se prestó por ella, y el empeño cobra el interés de cada categoría sobre su parte:
 * la tasa del empeño es el promedio ponderado (ej. 300 al 10 % + 512 al 8 % = 8,7389 %), por eso lleva 4 decimales.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pawn_items', function (Blueprint $table) {
            $table->decimal('loan_amount', 14, 2)->nullable()->after('appraised_value');
        });

        Schema::table('pawns', function (Blueprint $table) {
            $table->decimal('monthly_interest_rate', 8, 4)->change();
        });
    }

    public function down(): void
    {
        Schema::table('pawns', function (Blueprint $table) {
            $table->decimal('monthly_interest_rate', 6, 2)->change();
        });

        Schema::table('pawn_items', function (Blueprint $table) {
            $table->dropColumn('loan_amount');
        });
    }
};
