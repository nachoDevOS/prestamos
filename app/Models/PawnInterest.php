<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Database\Factories\PawnInterestFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PawnInterest extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<PawnInterestFactory> */
    use HasFactory;

    protected $fillable = [
        'period_number', 'start_date', 'end_date', 'principal_balance',
        'interest_rate', 'interest_amount', 'pawn_payment_id',
    ];

    protected function casts(): array
    {
        return [
            'period_number' => 'integer',
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'principal_balance' => 'decimal:2',
            'interest_rate' => 'decimal:4',
            'interest_amount' => 'decimal:2',
        ];
    }

    public function pawn(): BelongsTo
    {
        return $this->belongsTo(Pawn::class)->withTrashed();
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(PawnInterestAdjustment::class)->withTrashed()->orderBy('id');
    }

    public function originalAmount(): string
    {
        return $this->adjustments->first()?->previous_amount ?? $this->interest_amount;
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(PawnPayment::class, 'pawn_payment_id')->withTrashed();
    }
}
