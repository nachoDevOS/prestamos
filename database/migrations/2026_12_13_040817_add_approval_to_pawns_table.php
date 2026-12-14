<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pawns', function (Blueprint $table): void {
            $table->string('number', 20)->nullable()->change();
            $table->date('disbursed_at')->nullable()->change();
            $table->date('due_date')->nullable()->change();
            $table->date('interest_paid_until')->nullable()->change();
            $table->unsignedBigInteger('disbursement_cash_register_id')->nullable()->change();
            $table->foreignId('approved_by')->nullable()->constrained('users');
            $table->dateTime('approved_at')->nullable();
            $table->unsignedInteger('draft_version')->default(1);
        });

        Schema::table('pawn_items', function (Blueprint $table): void {
            $table->longText('contract_thumbnail')->nullable();
        });
    }

    public function down(): void
    {
        if (DB::table('pawns')->whereNull('number')->exists()) {
            throw new LogicException('Hay pendientes, incluso archivados, sin número de contrato.');
        }

        Schema::table('pawns', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('approved_by');
            $table->dropColumn(['approved_at', 'draft_version']);
            $table->string('number', 20)->nullable(false)->change();
            $table->date('disbursed_at')->nullable(false)->change();
            $table->date('due_date')->nullable(false)->change();
            $table->date('interest_paid_until')->nullable(false)->change();
            $table->unsignedBigInteger('disbursement_cash_register_id')->nullable(false)->change();
        });
        Schema::table('pawn_items', function (Blueprint $table): void {
            $table->dropColumn('contract_thumbnail');
        });
    }
};
