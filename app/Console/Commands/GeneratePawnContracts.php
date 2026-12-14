<?php

namespace App\Console\Commands;

use App\Models\Pawn;
use App\Services\PawnContractService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class GeneratePawnContracts extends Command
{
    protected $signature = 'pawns:contracts';

    protected $description = 'Reconstruye únicamente los contratos de empeño que nunca se emitieron';

    public function handle(PawnContractService $contracts): int
    {
        $count = 0;
        foreach (Pawn::without('publicCode')->whereNotNull('disbursed_at')->select('id')->lazyById() as $row) {
            $count += DB::transaction(function () use ($row, $contracts): int {
                $pawn = Pawn::lockForUpdate()->findOrFail($row->id);
                if ($pawn->contract()->withTrashed()->exists()) {
                    return 0;
                }
                $contracts->issue($pawn, reconstructed: true);

                return 1;
            });
        }
        $this->info("Contratos reconstruidos: {$count}.");

        return self::SUCCESS;
    }
}
