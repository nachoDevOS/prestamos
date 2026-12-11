<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * VISITAS del cobrador: pagó, promesa de pago, no estaba… con GPS y foto. Historial de gestión de cobranza
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('collection_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_id')->constrained('loans');
            $table->foreignId('collector_id')->constrained('users');
            $table->foreignId('loan_payment_id')->nullable()->constrained('loan_payments');
            $table->string('result', 15);                        // App\Enums\VisitResult
            $table->date('promise_date')->nullable();
            $table->decimal('promise_amount', 14, 2)->nullable();
            $table->text('notes')->nullable();
            $table->string('photo')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('accuracy', 8, 2)->nullable();
            $table->unsignedInteger('distance_meters')->nullable();
            $table->dateTime('visited_at')->index();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collection_visits');
    }
};
