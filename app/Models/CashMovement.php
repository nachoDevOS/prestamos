<?php

namespace App\Models;

use App\Enums\CashMovementType;
use App\Enums\PaymentMethod;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** Movimiento de una caja (efectivo o QR, ver method). Lo crea siempre CashRegisterService::record(). */
class CashMovement extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['cash_register_id', 'type', 'direction', 'amount', 'method', 'concept', 'category', 'source_type', 'source_id', 'occurred_at'];

    protected function casts(): array
    {
        return [
            'type' => CashMovementType::class,
            'amount' => 'decimal:2',
            'method' => PaymentMethod::class,
            'occurred_at' => 'datetime',
        ];
    }

    public function cashRegister(): BelongsTo
    {
        return $this->belongsTo(CashRegister::class);
    }

    public function source(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }
}
