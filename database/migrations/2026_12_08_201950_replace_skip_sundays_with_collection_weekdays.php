<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * DÍAS DE COBRO: en vez de solo "no cobrar domingos", se marcan los días de la semana en que se cobra
 * (ISO: 1 = lunes … 7 = domingo). Va en el tipo de préstamo como valor base y se copia a cada préstamo.
 */
return new class extends Migration
{
    private const MONDAY_TO_SATURDAY = '[1,2,3,4,5,6]';

    private const EVERY_DAY = '[1,2,3,4,5,6,7]';

    public function up(): void
    {
        foreach (['loan_products' => 'default_term_days', 'loans' => 'installment_amount'] as $tableName => $afterColumn) {
            Schema::table($tableName, function (Blueprint $table) use ($afterColumn) {
                $table->json('collection_weekdays')->nullable()->after($afterColumn);
            });

            DB::table($tableName)->where('skip_sundays', true)->update(['collection_weekdays' => self::MONDAY_TO_SATURDAY]);
            DB::table($tableName)->where('skip_sundays', false)->update(['collection_weekdays' => self::EVERY_DAY]);

            Schema::table($tableName, function (Blueprint $table) {
                $table->dropColumn('skip_sundays');
            });
        }
    }

    public function down(): void
    {
        foreach (['loan_products', 'loans'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->boolean('skip_sundays')->default(true)->after('collection_weekdays');
            });

            DB::table($tableName)->where('collection_weekdays', self::EVERY_DAY)->update(['skip_sundays' => false]);

            Schema::table($tableName, function (Blueprint $table) {
                $table->dropColumn('collection_weekdays');
            });
        }
    }
};
