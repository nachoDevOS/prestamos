<?php

namespace App\Models;

use App\Enums\CashRegisterStatus;
use App\Enums\PaymentMethod;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Caja: turno de un cajero. Su saldo es la suma de sus movimientos (entradas − salidas): ver balanceCents().
 */
class CashRegister extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = [
        'number', 'user_id', 'status', 'opening_amount', 'opening_breakdown', 'opened_at', 'closed_at', 'closedUser_id',
        'expected_amount', 'counted_amount', 'difference', 'closing_breakdown', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'status' => CashRegisterStatus::class,
            'opening_amount' => 'decimal:2',
            'expected_amount' => 'decimal:2',
            'counted_amount' => 'decimal:2',
            'difference' => 'decimal:2',
            'opening_breakdown' => 'array',
            'closing_breakdown' => 'array',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closedUser_id')->withTrashed();
    }

    public function movements(): HasMany
    {
        return $this->hasMany(CashMovement::class);
    }

    /** @param  Builder<self>  $query */
    public function scopeOpen(Builder $query): void
    {
        $query->where('status', CashRegisterStatus::Open);
    }

    public function isOpen(): bool
    {
        return $this->status === CashRegisterStatus::Open;
    }

    /** Efectivo en la caja, en centavos: entradas − salidas en efectivo. Es lo que se cuenta en el arqueo. */
    public function balanceCents(): int
    {
        return $this->netCents(PaymentMethod::Cash);
    }

    /** Cobrado por QR en esta caja (no está en el cajón: va al banco). */
    public function qrCents(): int
    {
        return $this->netCents(PaymentMethod::Qr);
    }

    private function netCents(PaymentMethod $method): int
    {
        $totals = $this->movements()->where('method', $method)->selectRaw('direction, SUM(amount) as total')->groupBy('direction')->pluck('total', 'direction');

        return Money::cents($totals['in'] ?? 0) - Money::cents($totals['out'] ?? 0);
    }
}
