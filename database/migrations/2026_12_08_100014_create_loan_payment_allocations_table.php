<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A QUÉ CUOTAS fue cada cobro: primero la mora, luego la cuota, de la más antigua a la más nueva
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loan_payment_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_payment_id')->constrained('loan_payments');
            $table->foreignId('loan_installment_id')->constrained('loan_installments');
            $table->decimal('amount', 14, 2)->default(0);     // A la cuota
            $table->decimal('late_fee', 14, 2)->default(0);   // A la mora
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loan_payment_allocations');
    }
};
