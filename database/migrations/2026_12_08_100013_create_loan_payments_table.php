<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * COBROS. En oficina entran directo a la caja; en la calle quedan "en mano" del cobrador
 * (cash_register_id null) hasta su rendición. Guardan el GPS del momento del cobro.
 * Un cobro no se borra: se ANULA (voided_at) y sus montos vuelven a las cuotas
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loan_payments', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                                  // RC-000001
            $table->foreignId('loan_id')->constrained('loans');
            $table->foreignId('collector_id')->constrained('users');                 // Quién recibió el dinero
            $table->foreignId('cash_register_id')->nullable()->constrained('cash_registers');
            $table->foreignId('collector_settlement_id')->nullable()->constrained('collector_settlements');
            $table->string('channel', 10);                                           // office | field
            $table->string('method', 15);                                            // App\Enums\PaymentMethod
            $table->decimal('amount', 14, 2);
            $table->decimal('applied_installments', 14, 2)->default(0);
            $table->decimal('applied_late_fees', 14, 2)->default(0);
            $table->dateTime('paid_at')->index();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('accuracy', 8, 2)->nullable();                           // Precisión del GPS en metros
            $table->unsignedInteger('distance_meters')->nullable();                  // Distancia al lugar más cercano del cliente
            $table->text('notes')->nullable();
            $table->dateTime('voided_at')->nullable();
            $table->foreignId('voidUser_id')->nullable()->constrained('users');
            $table->text('void_reason')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loan_payments');
    }
};
