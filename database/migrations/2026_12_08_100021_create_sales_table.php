<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * VENTAS de artículos del inventario (al contado)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                          // VT-000001
            $table->foreignId('customer_id')->nullable()->constrained('customers');
            $table->string('buyer_name', 120)->nullable();                   // Comprador sin ficha de cliente
            $table->foreignId('cash_register_id')->constrained('cash_registers');
            $table->decimal('subtotal', 14, 2);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('total', 14, 2);
            $table->dateTime('sold_at');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};
