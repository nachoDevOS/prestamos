<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Rendición: el cobrador entrega en caja el efectivo que cobró en la calle. */
class CollectorSettlement extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = [
        'number', 'collector_id', 'cash_register_id', 'payments_count', 'expected_cash', 'non_cash_amount',
        'delivered_cash', 'difference', 'settled_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'payments_count' => 'integer',
            'expected_cash' => 'decimal:2',
            'non_cash_amount' => 'decimal:2',
            'delivered_cash' => 'decimal:2',
            'difference' => 'decimal:2',
            'settled_at' => 'datetime',
        ];
    }

    public function collector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collector_id')->withTrashed();
    }

    public function cashRegister(): BelongsTo
    {
        return $this->belongsTo(CashRegister::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(LoanPayment::class);
    }
}
