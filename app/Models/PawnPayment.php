<?php

namespace App\Models;

use App\Enums\PawnPaymentType;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Pago de un empeño: interés, amortización o rescate. */
class PawnPayment extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = [
        'number', 'pawn_id', 'cash_register_id', 'type', 'months_paid', 'interest_amount', 'principal_amount', 'amount',
        'interest_paid_until', 'paid_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'type' => PawnPaymentType::class,
            'months_paid' => 'integer',
            'interest_amount' => 'decimal:2',
            'principal_amount' => 'decimal:2',
            'amount' => 'decimal:2',
            'interest_paid_until' => 'date:Y-m-d',
            'paid_at' => 'datetime',
        ];
    }

    public function pawn(): BelongsTo
    {
        return $this->belongsTo(Pawn::class)->withTrashed();
    }

    public function cashRegister(): BelongsTo
    {
        return $this->belongsTo(CashRegister::class);
    }
}
