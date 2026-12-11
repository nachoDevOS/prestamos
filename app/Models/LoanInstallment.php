<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Cuota del cronograma de un préstamo. */
class LoanInstallment extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['loan_id', 'number', 'due_date', 'amount', 'paid_amount', 'late_fee', 'late_fee_paid', 'paid_at'];

    protected function casts(): array
    {
        return [
            'number' => 'integer',
            'due_date' => 'date:Y-m-d',
            'amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
            'late_fee' => 'decimal:2',
            'late_fee_paid' => 'decimal:2',
            'paid_at' => 'datetime',
        ];
    }

    public function loan(): BelongsTo
    {
        return $this->belongsTo(Loan::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(LoanPaymentAllocation::class);
    }

    /** Lo que falta de la cuota (sin mora), en centavos. */
    public function pendingCents(): int
    {
        return Money::cents($this->amount) - Money::cents($this->paid_amount);
    }

    /** Mora pendiente, en centavos. */
    public function pendingLateFeeCents(): int
    {
        return Money::cents($this->late_fee) - Money::cents($this->late_fee_paid);
    }

    /** @param  Builder<self>  $query */
    public function scopeUnpaid(Builder $query): void
    {
        $query->whereColumn('paid_amount', '<', 'amount');
    }

    /**
     * Vencidas (antes de hoy) y sin pagar por completo.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOverdue(Builder $query): void
    {
        $query->unpaid()->whereDate('due_date', '<', today());
    }
}
