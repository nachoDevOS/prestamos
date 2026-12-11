<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * CRONOGRAMA: una fila por cuota. La mora (late_fee) la actualiza a diario el comando loans:late-fees
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loan_installments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_id')->constrained('loans');
            $table->unsignedSmallInteger('number');
            $table->date('due_date')->index();
            $table->decimal('amount', 14, 2);
            $table->decimal('paid_amount', 14, 2)->default(0);
            $table->decimal('late_fee', 14, 2)->default(0);       // Mora generada
            $table->decimal('late_fee_paid', 14, 2)->default(0);
            $table->dateTime('paid_at')->nullable();              // Cuando quedó pagada por completo
            $table->timestamps();
            $table->auditable();

            $table->unique(['loan_id', 'number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loan_installments');
    }
};
