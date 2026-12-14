<?php

namespace App\Console\Commands;

use App\Enums\PawnStatus;
use App\Models\Pawn;
use App\Services\PawnInterestSchedule;
use Illuminate\Console\Command;

class RefreshPawnInterests extends Command
{
    protected $signature = 'pawns:interests {--history : Incluir los contratos cerrados}';

    protected $description = 'Completa los períodos de interés de empeños sin duplicar cobros';

    public function handle(PawnInterestSchedule $schedule): int
    {
        $query = Pawn::without('publicCode')->whereNotNull('disbursed_at')->select('id');
        if (! $this->option('history')) {
            $query->where('status', PawnStatus::Active);
        }

        $count = 0;
        foreach ($query->lazyById() as $pawn) {
            $schedule->refresh($pawn);
            $count++;
        }

        $this->info("Empeños revisados: {$count}.");

        return self::SUCCESS;
    }
}
