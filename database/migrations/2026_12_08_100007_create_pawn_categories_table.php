<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * CATEGORÍAS DE PRENDA: interés mensual, % que se presta sobre el avalúo, días de gracia
 * y los DATOS que se piden al recibir la prenda (features: Marca, Modelo, Placa, Chasis…)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pawn_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('kind', 15);                              // App\Enums\PawnCategoryKind
            $table->decimal('monthly_interest_rate', 6, 2);          // % mensual sobre el capital pendiente
            $table->decimal('loan_to_value', 5, 2);                  // % máximo a prestar sobre el avalúo
            $table->unsignedSmallInteger('grace_days')->default(15); // Días después del vencimiento antes de adjudicar
            $table->json('features')->nullable();                    // ["Marca", "Modelo", "Serie"]
            $table->string('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pawn_categories');
    }
};
