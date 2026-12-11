<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * La frecuencia de cobro (diario, semanal, quincenal, mensual) se elige en cada préstamo, no en el tipo de préstamo.
 * Por eso el plazo del tipo pasa a medirse en DÍAS DE COBRO (24 = 24 cuotas diarias ≈ 4 semanas ≈ 1 mes)
 * y se convierte a la frecuencia elegida al solicitar. Los valores existentes se convierten a días.
 */
return new class extends Migration
{
    /** Días de cobro que cubre una cuota de cada frecuencia: [sin domingos, con domingos]. */
    private const DAYS_PER_INSTALLMENT = [
        'daily' => [1, 1],
        'weekly' => [6, 7],
        'biweekly' => [13, 15],
        'monthly' => [26, 30],
    ];

    public function up(): void
    {
        Schema::table('loan_products', function (Blueprint $table) {
            $table->renameColumn('min_installments', 'min_term_days');
            $table->renameColumn('max_installments', 'max_term_days');
            $table->renameColumn('default_installments', 'default_term_days');
        });

        foreach (DB::table('loan_products')->get() as $type) {
            $factor = (self::DAYS_PER_INSTALLMENT[$type->frequency] ?? [1, 1])[$type->skip_sundays ? 0 : 1];
            if ($factor > 1) {
                DB::table('loan_products')->where('id', $type->id)->update([
                    'min_term_days' => min(65535, $type->min_term_days * $factor),
                    'max_term_days' => min(65535, $type->max_term_days * $factor),
                    'default_term_days' => min(65535, $type->default_term_days * $factor),
                ]);
            }
        }

        Schema::table('loan_products', function (Blueprint $table) {
            $table->dropColumn('frequency');
        });
    }

    public function down(): void
    {
        Schema::table('loan_products', function (Blueprint $table) {
            $table->string('frequency', 20)->default('daily')->after('description');
        });

        Schema::table('loan_products', function (Blueprint $table) {
            $table->renameColumn('min_term_days', 'min_installments');
            $table->renameColumn('max_term_days', 'max_installments');
            $table->renameColumn('default_term_days', 'default_installments');
        });
    }
};
