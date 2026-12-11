<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PRENDAS de un empeño. Joyas: peso y quilataje. Otras: los datos de su categoría (features)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pawn_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pawn_id')->constrained('pawns');
            $table->foreignId('pawn_category_id')->constrained('pawn_categories');
            $table->string('description');
            $table->unsignedSmallInteger('quantity')->default(1);
            $table->decimal('weight_grams', 10, 2)->nullable();
            $table->unsignedTinyInteger('karat')->nullable();            // 10, 14, 18, 24
            $table->json('features')->nullable();                        // {"Marca": "Samsung", "Serie": "…"}
            $table->decimal('appraised_value', 14, 2);
            $table->string('photo')->nullable();
            $table->string('status', 15);                                // App\Enums\PawnItemStatus
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pawn_items');
    }
};
