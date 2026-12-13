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
        Schema::create('pawn_interests', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('pawn_id')->constrained();
            $table->unsignedInteger('period_number');
            $table->unique(['pawn_id', 'period_number']);
            $table->date('start_date');
            $table->date('end_date');
            $table->decimal('principal_balance', 14, 2);
            $table->decimal('interest_rate', 8, 4);
            $table->decimal('interest_amount', 14, 2);
            $table->foreignId('pawn_payment_id')->nullable()->constrained();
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
        Schema::dropIfExists('pawn_interests');
    }
};
