<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** El nombre completo puede contener cinco campos de 80 caracteres y cuatro espacios. */
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table): void {
            $table->string('buyer_name', 404)->nullable()->change();
        });
    }

    /** Reducir la columna podría truncar nombres de recibos ya emitidos. */
    public function down(): void {}
};
