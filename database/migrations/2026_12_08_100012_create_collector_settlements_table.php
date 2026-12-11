<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * RENDICIONES: el cobrador entrega en caja lo que cobró en la calle. Diferencia = entregado − esperado
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('collector_settlements', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                       // RD-000001
            $table->foreignId('collector_id')->constrained('users');
            $table->foreignId('cash_register_id')->constrained('cash_registers');
            $table->unsignedInteger('payments_count');
            $table->decimal('expected_cash', 14, 2);                      // Cobros en efectivo
            $table->decimal('non_cash_amount', 14, 2)->default(0);        // Cobros por QR / transferencia (no se entregan)
            $table->decimal('delivered_cash', 14, 2);
            $table->decimal('difference', 14, 2);
            $table->dateTime('settled_at');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collector_settlements');
    }
};
