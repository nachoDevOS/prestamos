<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * LUGARES DEL CLIENTE además del domicilio de su ficha: negocio, trabajo… con su pin en el mapa.
 * Los usa el cobrador para llegar ("Ir") y el sistema para verificar dónde se registró un cobro.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_addresses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_id')->constrained('customers');
            $table->string('type', 20);                          // App\Enums\AddressType
            $table->string('address');                           // Calle, número, zona
            $table->string('reference')->nullable();             // "Portón verde, al lado de la farmacia"
            $table->string('visit_hours', 80)->nullable();       // "Lun a Sáb 8:00 a 13:00"
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('photo')->nullable();                 // Foto de la fachada
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_addresses');
    }
};
