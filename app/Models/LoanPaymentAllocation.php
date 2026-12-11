<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Parte de un cobro aplicada a una cuota: mora (late_fee) y cuota (amount). */
class LoanPaymentAllocation extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['loan_payment_id', 'loan_installment_id', 'amount', 'late_fee'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'late_fee' => 'decimal:2'];
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(LoanPayment::class, 'loan_payment_id');
    }

    public function installment(): BelongsTo
    {
        return $this->belongsTo(LoanInstallment::class, 'loan_installment_id');
    }
}
