<?php

namespace App\Console\Commands;

use App\Models\Loan;
use App\Services\LoanService;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

/**
 * php artisan loans:late-fees
 *
 * Recalcula la mora de las cuotas vencidas de todos los préstamos vigentes.
 * Corre solo cada madrugada (routes/console.php). También se recalcula al abrir o cobrar un préstamo.
 */
class RefreshLateFees extends Command
{
    protected $signature = 'loans:late-fees';

    protected $description = 'Recalcula la mora de las cuotas vencidas';

    public function handle(LoanService $loans): int
    {
        $today = CarbonImmutable::today();
        $count = 0;

        Loan::overdue()->where('late_fee_value', '>', 0)->lazyById()->each(function (Loan $loan) use ($loans, $today, &$count) {
            $loans->refreshLateFees($loan, $today);
            $count++;
        });

        $this->info("Mora recalculada en {$count} préstamos.");

        return self::SUCCESS;
    }
}
