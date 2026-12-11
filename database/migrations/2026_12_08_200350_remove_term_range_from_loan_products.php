<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * El tipo de préstamo solo guarda los días del préstamo (default_term_days) como valor base:
 * se quita el rango "habitual" mínimo/máximo, que solo mostraba un aviso al solicitar.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('loan_products', function (Blueprint $table) {
            $table->dropColumn(['min_term_days', 'max_term_days']);
        });
    }

    public function down(): void
    {
        Schema::table('loan_products', function (Blueprint $table) {
            $table->unsignedSmallInteger('min_term_days')->default(1)->after('max_amount');
            $table->unsignedSmallInteger('max_term_days')->default(365)->after('min_term_days');
        });
    }
};
