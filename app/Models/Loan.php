<?php

namespace App\Models;

use App\Enums\LateFeeType;
use App\Enums\LoanStatus;
use App\Enums\PaymentFrequency;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Préstamo con cuotas (diario, semanal, quincenal o mensual). Todo cambio de estado o de dinero pasa por
 * App\Services\LoanService: no actualizar los montos a mano.
 */
class Loan extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = [
        'number', 'customer_id', 'guarantor_id', 'loan_product_id', 'collection_route_id', 'previous_loan_id',
        'frequency', 'principal', 'interest_rate', 'interest_amount', 'total_amount', 'installments_count', 'installment_amount',
        'collection_weekdays', 'skip_holidays', 'late_fee_type', 'late_fee_value', 'grace_days',
        'status', 'loan_date', 'notes', 'approved_at', 'approvedUser_id', 'rejection_reason',
        'disbursed_at', 'disbursedUser_id', 'disbursement_cash_register_id', 'first_due_date', 'last_due_date',
        'paid_amount', 'late_fee_paid', 'paid_at', 'cancelled_at', 'cancel_reason',
    ];

    protected function casts(): array
    {
        return [
            'status' => LoanStatus::class,
            'frequency' => PaymentFrequency::class,
            'late_fee_type' => LateFeeType::class,
            'principal' => 'decimal:2',
            'interest_rate' => 'decimal:2',
            'interest_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'installment_amount' => 'decimal:2',
            'late_fee_value' => 'decimal:2',
            'paid_amount' => 'decimal:2',
            'late_fee_paid' => 'decimal:2',
            'installments_count' => 'integer',
            'grace_days' => 'integer',
            'collection_weekdays' => 'array',
            'skip_holidays' => 'boolean',
            'approved_at' => 'datetime',
            'disbursed_at' => 'datetime',
            'paid_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'loan_date' => 'date:Y-m-d',
            'first_due_date' => 'date:Y-m-d',
            'last_due_date' => 'date:Y-m-d',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function guarantor(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'guarantor_id')->withTrashed();
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(LoanProduct::class, 'loan_product_id')->withTrashed();
    }

    public function route(): BelongsTo
    {
        return $this->belongsTo(CollectionRoute::class, 'collection_route_id')->withTrashed();
    }

    public function previousLoan(): BelongsTo
    {
        return $this->belongsTo(self::class, 'previous_loan_id');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedUser_id')->withTrashed();
    }

    public function disbursedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'disbursedUser_id')->withTrashed();
    }

    public function installments(): HasMany
    {
        return $this->hasMany(LoanInstallment::class)->orderBy('number');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(LoanPayment::class)->latest('paid_at');
    }

    public function visits(): HasMany
    {
        return $this->hasMany(CollectionVisit::class)->latest('visited_at');
    }

    /** Fotos y PDF adjuntos (CI, boletas, garantías). */
    public function attachments(): HasMany
    {
        return $this->hasMany(LoanAttachment::class)->latest('id');
    }

    /** Saldo de cuotas (capital + interés) sin la mora, en centavos. */
    public function balanceCents(): int
    {
        return Money::cents($this->total_amount) - Money::cents($this->paid_amount);
    }

    /** @param  Builder<self>  $query */
    public function scopeActive(Builder $query): void
    {
        $query->where('status', LoanStatus::Active);
    }

    /**
     * Préstamos vigentes con al menos una cuota vencida sin pagar.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOverdue(Builder $query): void
    {
        $query->active()->whereHas('installments', fn (Builder $q) => $q->overdue());
    }

    /**
     * Busca por número de préstamo o por datos del cliente.
     *
     * @param  Builder<self>  $query
     */
    public function scopeSearch(Builder $query, ?string $search): void
    {
        if (blank($search)) {
            return;
        }

        $query->where(fn (Builder $q) => $q
            ->where('number', 'like', '%'.trim($search).'%')
            ->orWhereHas('customer', fn (Builder $c) => $c->search($search)));
    }
}
