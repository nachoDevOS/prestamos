<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * RUTAS DE COBRANZA: una zona con su cobrador. Cada préstamo pertenece a una ruta
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('collection_routes', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('color', 9)->default('#0D6EFD');                      // Color del pin en los mapas
            $table->string('description')->nullable();
            $table->foreignId('collector_id')->nullable()->constrained('users'); // Cobrador asignado
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collection_routes');
    }
};
