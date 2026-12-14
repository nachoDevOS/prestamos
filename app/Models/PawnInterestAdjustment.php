<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Database\Factories\PawnInterestAdjustmentFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PawnInterestAdjustment extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<PawnInterestAdjustmentFactory> */
    use HasFactory;

    protected $fillable = ['previous_amount', 'new_amount', 'reason'];

    protected function casts(): array
    {
        return ['previous_amount' => 'decimal:2', 'new_amount' => 'decimal:2'];
    }

    public function interest(): BelongsTo
    {
        return $this->belongsTo(PawnInterest::class, 'pawn_interest_id')->withTrashed();
    }
}
