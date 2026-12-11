<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PAGOS DE EMPEÑO: interés (renovación), amortización de capital o rescate
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pawn_payments', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                  // PE-000001
            $table->foreignId('pawn_id')->constrained('pawns');
            $table->foreignId('cash_register_id')->constrained('cash_registers');
            $table->string('type', 15);                              // App\Enums\PawnPaymentType
            $table->unsignedTinyInteger('months_paid')->default(0);
            $table->decimal('interest_amount', 14, 2)->default(0);
            $table->decimal('principal_amount', 14, 2)->default(0);
            $table->decimal('amount', 14, 2);
            $table->date('interest_paid_until');                     // Hasta dónde quedó pagado el interés
            $table->dateTime('paid_at');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pawn_payments');
    }
};
