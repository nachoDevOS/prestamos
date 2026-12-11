<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * CAJAS: el turno de un cajero, desde la apertura (conteo de billetes) hasta el cierre (arqueo).
 * El saldo NO se guarda: es la suma de cash_movements (entradas − salidas)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_registers', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                 // CJ-000001
            $table->foreignId('user_id')->constrained('users');     // Cajero responsable
            $table->string('status', 10)->index();                  // App\Enums\CashRegisterStatus
            $table->decimal('opening_amount', 14, 2)->default(0);
            $table->json('opening_breakdown')->nullable();          // {"200": 3, "100": 5, …} billetes y monedas
            $table->dateTime('opened_at');
            $table->dateTime('closed_at')->nullable();
            $table->foreignId('closedUser_id')->nullable()->constrained('users');
            $table->decimal('expected_amount', 14, 2)->nullable();  // Saldo según el sistema al cerrar
            $table->decimal('counted_amount', 14, 2)->nullable();   // Efectivo contado
            $table->decimal('difference', 14, 2)->nullable();       // contado − esperado (negativo = faltante)
            $table->json('closing_breakdown')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_registers');
    }
};
