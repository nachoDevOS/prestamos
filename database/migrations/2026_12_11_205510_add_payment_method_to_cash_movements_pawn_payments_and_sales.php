<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * FORMA DE PAGO: efectivo, QR o mixto (App\Support\PaymentSplit).
 *   cash_movements.method: un pago mixto deja dos movimientos (efectivo y QR). El saldo/arqueo de la caja suma solo el efectivo.
 *   pawn_payments y sales: forma de pago y cuánto fue en efectivo y cuánto por QR.
 * Todo lo anterior fue en efectivo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cash_movements', function (Blueprint $table) {
            $table->string('method', 15)->default('cash')->after('amount');   // App\Enums\PaymentMethod
        });

        foreach (['pawn_payments' => 'amount', 'sales' => 'total'] as $tableName => $totalColumn) {
            Schema::table($tableName, function (Blueprint $table) use ($totalColumn) {
                $table->string('method', 15)->default('cash')->after($totalColumn);   // App\Enums\PaymentMethod
                $table->decimal('cash_amount', 14, 2)->default(0)->after('method');
                $table->decimal('qr_amount', 14, 2)->default(0)->after('cash_amount');
            });

            DB::table($tableName)->update(['cash_amount' => DB::raw($totalColumn)]);
        }
    }

    public function down(): void
    {
        foreach (['pawn_payments', 'sales'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->dropColumn(['method', 'cash_amount', 'qr_amount']);
            });
        }

        Schema::table('cash_movements', function (Blueprint $table) {
            $table->dropColumn('method');
        });
    }
};
