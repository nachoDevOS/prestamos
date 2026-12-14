<?php

namespace App\Models;

use App\Enums\PawnItemStatus;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Prenda de un empeño. */
class PawnItem extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['pawn_id', 'pawn_category_id', 'description', 'quantity', 'weight_grams', 'karat', 'silver_purity', 'features', 'appraised_value', 'loan_amount', 'monthly_interest_rate', 'photo', 'contract_thumbnail', 'status'];

    protected $hidden = ['contract_thumbnail'];

    protected function casts(): array
    {
        return [
            'status' => PawnItemStatus::class,
            'quantity' => 'integer',
            'weight_grams' => 'decimal:2',
            'karat' => 'integer',
            'silver_purity' => 'integer',
            'features' => 'array',
            'appraised_value' => 'decimal:2',
            'loan_amount' => 'decimal:2',
            'monthly_interest_rate' => 'decimal:2',
        ];
    }

    public function pawn(): BelongsTo
    {
        return $this->belongsTo(Pawn::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(PawnCategory::class, 'pawn_category_id')->withTrashed();
    }
}
