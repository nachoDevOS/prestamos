<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pawns', function (Blueprint $table): void {
            $table->date('proposed_date')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('pawns', function (Blueprint $table): void {
            $table->dropColumn('proposed_date');
        });
    }
};
