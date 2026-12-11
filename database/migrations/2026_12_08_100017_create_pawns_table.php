<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * EMPEÑOS: préstamo con garantía de prendas. Interés mensual sobre el capital pendiente.
 * interest_paid_until = hasta qué fecha está pagado el interés. Pagar interés renueva el contrato
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pawns', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                            // EM-000001
            $table->foreignId('customer_id')->constrained('customers');
            $table->string('status', 15)->index();                             // App\Enums\PawnStatus
            $table->decimal('appraised_total', 14, 2);                         // Avalúo de todas las prendas
            $table->decimal('principal', 14, 2);                               // Capital prestado
            $table->decimal('principal_balance', 14, 2);                       // Capital pendiente
            $table->decimal('monthly_interest_rate', 6, 2);
            $table->unsignedTinyInteger('term_months');
            $table->unsignedSmallInteger('grace_days');
            $table->date('disbursed_at');
            $table->date('due_date')->index();                                 // Fecha límite (se mueve al pagar interés)
            $table->date('interest_paid_until');
            $table->string('storage_location', 120)->nullable();               // Estante, caja fuerte, garaje…
            $table->text('notes')->nullable();
            $table->foreignId('disbursement_cash_register_id')->constrained('cash_registers');
            $table->dateTime('redeemed_at')->nullable();
            $table->dateTime('forfeited_at')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pawns');
    }
};
