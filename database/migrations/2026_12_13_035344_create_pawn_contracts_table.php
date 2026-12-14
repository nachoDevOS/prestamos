<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('pawn_contracts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('pawn_id')->unique()->constrained();
            $table->boolean('reconstructed')->default(false);
            $table->longText('pdf_base64');
            $table->string('sha256', 64);
            $table->timestamps();
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('pawn_contracts');
    }
};
