<?php

namespace App\Models;

use App\Enums\LateFeeType;
use App\Enums\PaymentFrequency;
use App\Models\Concerns\Auditable;
use App\Support\Weekdays;
use Database\Factories\LoanProductFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tipo de préstamo (ej: "Comerciante", "Asalariado"): mora y días sin cobro fijos; interés y plazo SUGERIDOS.
 * El plazo va en días de cobro (24 = 24 cuotas diarias). La frecuencia de cobro se elige en cada préstamo.
 */
class LoanProduct extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<LoanProductFactory> */
    use HasFactory;

    protected $fillable = [
        'name', 'description', 'interest_rate', 'min_amount', 'max_amount',
        'default_term_days', 'collection_weekdays', 'skip_holidays',
        'late_fee_type', 'late_fee_value', 'grace_days', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'late_fee_type' => LateFeeType::class,
            'interest_rate' => 'decimal:2',
            'min_amount' => 'decimal:2',
            'max_amount' => 'decimal:2',
            'late_fee_value' => 'decimal:2',
            'default_term_days' => 'integer',
            'grace_days' => 'integer',
            'collection_weekdays' => 'array',
            'skip_holidays' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /** Plazo sugerido convertido a cuotas de la frecuencia elegida: 24 días ≈ 4 semanas ≈ 1 mes. */
    public function suggestedInstallments(PaymentFrequency $frequency): int
    {
        return max(1, (int) round($this->default_term_days / $frequency->collectionDays(count(Weekdays::normalize($this->collection_weekdays)))));
    }

    public function loans(): HasMany
    {
        return $this->hasMany(Loan::class);
    }
}
