<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PRODUCTOS DE CRÉDITO: reglas de cada tipo de préstamo. Al crear un préstamo se COPIAN a él:
 * cambiar el producto no altera los préstamos ya hechos
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loan_products', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('description')->nullable();
            $table->string('frequency', 20);                              // App\Enums\PaymentFrequency
            $table->decimal('interest_rate', 6, 2);                        // % sobre el capital por todo el plazo (interés fijo)
            $table->decimal('min_amount', 14, 2)->default(0);
            $table->decimal('max_amount', 14, 2)->nullable();             // null = sin tope
            $table->unsignedSmallInteger('min_installments')->default(1);
            $table->unsignedSmallInteger('max_installments');
            $table->unsignedSmallInteger('default_installments');
            $table->boolean('skip_sundays')->default(true);               // No se cobra en domingo
            $table->boolean('skip_holidays')->default(true);              // No se cobra en feriados
            $table->string('late_fee_type', 10)->default('fixed');         // App\Enums\LateFeeType
            $table->decimal('late_fee_value', 10, 2)->default(0);          // 0 = sin mora
            $table->unsignedSmallInteger('grace_days')->default(0);        // Días de atraso sin mora
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loan_products');
    }
};
