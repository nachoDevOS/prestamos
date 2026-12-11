<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * INVENTARIO DE VENTA: prendas adjudicadas de empeños vencidos (o artículos cargados a mano)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_items', function (Blueprint $table) {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('number', 20)->unique();                                  // IN-000001
            $table->foreignId('pawn_item_id')->nullable()->constrained('pawn_items');
            $table->foreignId('pawn_category_id')->nullable()->constrained('pawn_categories');
            $table->string('name');
            $table->text('description')->nullable();
            $table->decimal('cost', 14, 2);                                          // Capital que quedó sin recuperar
            $table->decimal('sale_price', 14, 2);
            $table->string('photo')->nullable();
            $table->string('status', 15)->index();                                   // App\Enums\InventoryStatus
            $table->dateTime('sold_at')->nullable();
            $table->timestamps();
            $table->auditable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_items');
    }
};
