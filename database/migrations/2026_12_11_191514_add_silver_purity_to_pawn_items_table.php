<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Joyas de plata: ley de la plata de cada prenda (900, 925, 950). El oro sigue usando karat.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pawn_items', function (Blueprint $table) {
            $table->unsignedSmallInteger('silver_purity')->nullable()->after('karat');
        });
    }

    public function down(): void
    {
        Schema::table('pawn_items', function (Blueprint $table) {
            $table->dropColumn('silver_purity');
        });
    }
};
