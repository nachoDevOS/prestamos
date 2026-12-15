<?php

namespace App\Models;

use App\Enums\PawnStatus;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Empeño: préstamo con garantía de prendas. Interés mensual sobre el capital pendiente.
 * Cálculos (interés al día, vencimiento) en App\Services\PawnService.
 */
class Pawn extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = [
        'number', 'customer_id', 'status', 'appraised_total', 'principal', 'principal_balance', 'monthly_interest_rate',
        'term_months', 'grace_days', 'proposed_date', 'disbursed_at', 'due_date', 'interest_paid_until', 'storage_location', 'notes',
        'approved_by', 'approved_at', 'draft_version', 'disbursement_cash_register_id', 'redeemed_at', 'forfeited_at',
    ];

    protected function casts(): array
    {
        return [
            'approved_at' => 'datetime',
            'draft_version' => 'integer',
            'status' => PawnStatus::class,
            'appraised_total' => 'decimal:2',
            'principal' => 'decimal:2',
            'principal_balance' => 'decimal:2',
            'monthly_interest_rate' => 'decimal:4',
            'term_months' => 'integer',
            'grace_days' => 'integer',
            'proposed_date' => 'date:Y-m-d',
            'disbursed_at' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'interest_paid_until' => 'date:Y-m-d',
            'redeemed_at' => 'datetime',
            'forfeited_at' => 'datetime',
        ];
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by')->withTrashed();
    }

    public function contract(): HasOne
    {
        return $this->hasOne(PawnContract::class);
    }

    public function interests(): HasMany
    {
        return $this->hasMany(PawnInterest::class)->orderBy('period_number');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(PawnItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PawnPayment::class)->latest('paid_at');
    }

    /**
     * Vigentes cuya fecha límite + días de gracia ya pasó: se pueden adjudicar.
     *
     * @param  Builder<self>  $query
     */
    public function scopeExpired(Builder $query): void
    {
        $query->where('status', PawnStatus::Active)
            ->whereRaw($query->getConnection()->getDriverName() === 'sqlite'
                ? "date(due_date, '+' || grace_days || ' days') < ?"
                : 'DATE_ADD(due_date, INTERVAL grace_days DAY) < ?', [today()->toDateString()]);
    }

    /**
     * Busca por número de empeño, datos del cliente o descripción de las prendas.
     *
     * @param  Builder<self>  $query
     */
    public function scopeSearch(Builder $query, ?string $search): void
    {
        if (blank($search)) {
            return;
        }

        $term = trim($search);
        $query->where(fn (Builder $q) => $q
            ->whereHas('publicCode', fn (Builder $code) => $code->where('code', $term))
            ->orWhere('number', 'like', "%{$term}%")
            ->orWhereHas('customer', fn (Builder $c) => $c->search($search))
            ->orWhereHas('items', fn (Builder $i) => $i->where('description', 'like', "%{$term}%")));
    }
}
