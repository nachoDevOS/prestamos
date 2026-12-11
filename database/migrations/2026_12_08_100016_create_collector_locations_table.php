<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * RASTREO GPS de los cobradores mientras tienen abierta la app de cobranza (un punto por minuto aprox.)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('collector_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->decimal('accuracy', 8, 2)->nullable();
            $table->unsignedTinyInteger('battery')->nullable();   // % de batería del celular
            $table->dateTime('recorded_at');
            $table->timestamps();
            $table->auditable();

            $table->index(['user_id', 'recorded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collector_locations');
    }
};
