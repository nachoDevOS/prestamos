<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * NUMERACIÓN CORRELATIVA de documentos (PD-000001, EM-000001, RC-000001…).
 * Una fila por tipo de documento; se incrementa bloqueando la fila (ver App\Models\Sequence::next).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sequences', function (Blueprint $table) {
            $table->id();
            $table->string('key', 40)->unique();              // loan, pawn, loan_payment…
            $table->unsignedBigInteger('value')->default(0);  // Último número entregado
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sequences');
    }
};
