<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Cobro de un préstamo. channel: office (en caja) o field (en la calle, con GPS).
 * Los cobros de la calle en efectivo quedan "en mano" del cobrador hasta su rendición (collector_settlement_id).
 */
class LoanPayment extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    public const CHANNEL_OFFICE = 'office';

    public const CHANNEL_FIELD = 'field';

    protected $fillable = [
        'number', 'loan_id', 'collector_id', 'cash_register_id', 'collector_settlement_id', 'channel', 'method',
        'amount', 'applied_installments', 'applied_late_fees', 'paid_at', 'latitude', 'longitude', 'accuracy',
        'distance_meters', 'notes', 'voided_at', 'voidUser_id', 'void_reason',
    ];

    protected function casts(): array
    {
        return [
            'method' => PaymentMethod::class,
            'amount' => 'decimal:2',
            'applied_installments' => 'decimal:2',
            'applied_late_fees' => 'decimal:2',
            'paid_at' => 'datetime',
            'voided_at' => 'datetime',
            'distance_meters' => 'integer',
        ];
    }

    public function loan(): BelongsTo
    {
        return $this->belongsTo(Loan::class)->withTrashed();
    }

    public function collector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collector_id')->withTrashed();
    }

    public function cashRegister(): BelongsTo
    {
        return $this->belongsTo(CashRegister::class);
    }

    public function settlement(): BelongsTo
    {
        return $this->belongsTo(CollectorSettlement::class, 'collector_settlement_id');
    }

    public function voidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voidUser_id')->withTrashed();
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(LoanPaymentAllocation::class);
    }

    public function isVoided(): bool
    {
        return $this->voided_at !== null;
    }

    /** @param  Builder<self>  $query */
    public function scopeValid(Builder $query): void
    {
        $query->whereNull('voided_at');
    }

    /**
     * Cobros de la calle que el cobrador todavía no rindió en caja.
     *
     * @param  Builder<self>  $query
     */
    public function scopePendingSettlement(Builder $query): void
    {
        $query->valid()->where('channel', self::CHANNEL_FIELD)->whereNull('cash_register_id')->whereNull('collector_settlement_id');
    }
}
