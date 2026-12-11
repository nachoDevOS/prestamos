<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PRÉSTAMOS (diarios, semanales, quincenales o mensuales). Las condiciones del producto se copian aquí.
 * Los totales pagados se recalculan desde los cobros (LoanService::syncTotals)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loans', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                                      // PD-000001
            $table->foreignId('customer_id')->constrained('customers');
            $table->foreignId('guarantor_id')->nullable()->constrained('customers');      // Garante
            $table->foreignId('loan_product_id')->constrained('loan_products');
            $table->foreignId('collection_route_id')->nullable()->constrained('collection_routes');
            $table->foreignId('previous_loan_id')->nullable()->constrained('loans');      // Renovación: préstamo que este cancela

            // Condiciones (copiadas del producto)
            $table->string('frequency', 20);
            $table->decimal('principal', 14, 2);                 // Capital prestado
            $table->decimal('interest_rate', 6, 2);              // % por todo el plazo
            $table->decimal('interest_amount', 14, 2);
            $table->decimal('total_amount', 14, 2);              // capital + interés
            $table->unsignedSmallInteger('installments_count');
            $table->decimal('installment_amount', 14, 2);        // Cuota normal (alguna puede variar por redondeo)
            $table->boolean('skip_sundays');
            $table->boolean('skip_holidays');
            $table->string('late_fee_type', 10);
            $table->decimal('late_fee_value', 10, 2);
            $table->unsignedSmallInteger('grace_days');

            $table->string('status', 20)->index();               // App\Enums\LoanStatus
            $table->text('notes')->nullable();

            $table->dateTime('approved_at')->nullable();
            $table->foreignId('approvedUser_id')->nullable()->constrained('users');
            $table->text('rejection_reason')->nullable();

            $table->dateTime('disbursed_at')->nullable();
            $table->foreignId('disbursedUser_id')->nullable()->constrained('users');
            $table->foreignId('disbursement_cash_register_id')->nullable()->constrained('cash_registers');
            $table->date('first_due_date')->nullable();
            $table->date('last_due_date')->nullable();

            $table->decimal('paid_amount', 14, 2)->default(0);   // Pagado de cuotas (capital + interés)
            $table->decimal('late_fee_paid', 14, 2)->default(0); // Mora pagada
            $table->dateTime('paid_at')->nullable();

            $table->dateTime('cancelled_at')->nullable();
            $table->text('cancel_reason')->nullable();

            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loans');
    }
};
