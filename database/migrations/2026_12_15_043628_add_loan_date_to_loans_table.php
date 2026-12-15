<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Fecha del préstamo elegida en la solicitud: al desembolsar, el cronograma se cuenta desde ella.
     * Los préstamos anteriores quedan en null y siguen contando desde el día del desembolso.
     */
    public function up(): void
    {
        Schema::table('loans', function (Blueprint $table) {
            $table->date('loan_date')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('loans', function (Blueprint $table) {
            $table->dropColumn('loan_date');
        });
    }
};
