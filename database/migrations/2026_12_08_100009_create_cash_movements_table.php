<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * MOVIMIENTOS DE CAJA: todo el efectivo que entra o sale. Es la fuente de verdad del saldo.
 * source = documento que lo originó (préstamo, cobro, empeño, venta…)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cash_register_id')->constrained('cash_registers');
            $table->string('type', 30);                     // App\Enums\CashMovementType
            $table->string('direction', 3);                 // in | out
            $table->decimal('amount', 14, 2);               // Siempre positivo
            $table->string('concept');
            $table->string('category', 60)->nullable();     // Categoría del gasto (combustible, alquiler…)
            $table->nullableMorphs('source');
            $table->dateTime('occurred_at');
            $table->timestamps();
            $table->auditable();

            $table->index(['cash_register_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_movements');
    }
};
