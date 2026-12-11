<?php

namespace App\Models\Concerns;

use App\Enums\PaymentMethod;
use App\Support\Money;
use App\Support\PaymentSplit;

/**
 * Documento cobrado en efectivo, por QR o mixto: columnas method, cash_amount y qr_amount
 * (ej. pawn_payments, sales). Ver App\Support\PaymentSplit.
 */
trait HasPaymentSplit
{
    public function paymentSplit(): PaymentSplit
    {
        return new PaymentSplit(
            $this->method ?? PaymentMethod::Cash,
            Money::cents($this->cash_amount),
            Money::cents($this->qr_amount),
        );
    }
}
