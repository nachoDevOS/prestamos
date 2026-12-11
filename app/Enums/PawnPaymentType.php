<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum PawnPaymentType: string
{
    use HasOptions;

    /** Solo interés: renueva el contrato. */
    case Interest = 'interest';
    /** Interés al día + parte del capital. */
    case Amortization = 'amortization';
    /** Interés + todo el capital: se devuelven las prendas. */
    case Redemption = 'redemption';

    public function label(): string
    {
        return match ($this) {
            self::Interest => 'Interés (renovación)',
            self::Amortization => 'Amortización',
            self::Redemption => 'Rescate',
        };
    }
}
