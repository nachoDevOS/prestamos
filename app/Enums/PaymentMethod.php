<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum PaymentMethod: string
{
    use HasOptions;

    case Cash = 'cash';
    case Qr = 'qr';
    case Transfer = 'transfer';
    /** Saldo pagado con un préstamo nuevo (renovación). No mueve efectivo. */
    case Renewal = 'renewal';

    public function label(): string
    {
        return match ($this) {
            self::Cash => 'Efectivo',
            self::Qr => 'QR',
            self::Transfer => 'Transferencia',
            self::Renewal => 'Renovación',
        };
    }

    /** Solo el efectivo entra a la caja física. */
    public function isCash(): bool
    {
        return $this === self::Cash;
    }

    /**
     * Métodos que puede elegir quien cobra (la renovación la usa solo el sistema).
     *
     * @return list<array{id: string, name: string}>
     */
    public static function collectable(): array
    {
        return array_values(array_filter(self::options(), fn (array $option) => $option['id'] !== self::Renewal->value));
    }
}
