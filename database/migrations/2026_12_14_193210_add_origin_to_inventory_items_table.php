<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_items', function (Blueprint $table): void {
            $table->string('origin', 15)->nullable()->after('number');
        });

        DB::table('inventory_items')->update([
            'origin' => DB::raw("CASE WHEN pawn_item_id IS NULL THEN 'manual' ELSE 'pawn' END"),
        ]);

        Schema::table('inventory_items', function (Blueprint $table): void {
            $table->string('origin', 15)->nullable(false)->change();
            $table->index('origin');
        });
    }

    public function down(): void
    {
        Schema::table('inventory_items', function (Blueprint $table): void {
            $table->dropIndex(['origin']);
            $table->dropColumn('origin');
        });
    }
};
