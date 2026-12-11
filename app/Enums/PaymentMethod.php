<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum PaymentMethod: string
{
    use HasOptions;

    case Cash = 'cash';
    case Qr = 'qr';
    /** Ya no se ofrece: queda para mostrar cobros antiguos. */
    case Transfer = 'transfer';
    /** Parte en efectivo y parte por QR (ver App\Support\PaymentSplit). */
    case Mixed = 'mixed';
    /** Saldo pagado con un préstamo nuevo (renovación). No mueve efectivo. */
    case Renewal = 'renewal';

    public function label(): string
    {
        return match ($this) {
            self::Cash => 'Efectivo',
            self::Qr => 'QR',
            self::Transfer => 'Transferencia',
            self::Renewal => 'Renovación',
            self::Mixed => 'Mixto',
        };
    }

    /** Solo el efectivo entra a la caja física. */
    public function isCash(): bool
    {
        return $this === self::Cash;
    }

    /**
     * Cuotas de préstamos: efectivo o QR (mixto todavía no está en préstamos).
     *
     * @return list<array{id: string, name: string}>
     */
    public static function collectable(): array
    {
        return self::optionsFor([self::Cash, self::Qr]);
    }

    /**
     * Cobros con el componente global de forma de pago (empeños, ventas): efectivo, QR o mixto.
     *
     * @return list<array{id: string, name: string}>
     */
    public static function checkout(): array
    {
        return self::optionsFor([self::Cash, self::Qr, self::Mixed]);
    }

    /**
     * @param  list<self>  $methods
     * @return list<array{id: string, name: string}>
     */
    private static function optionsFor(array $methods): array
    {
        return array_map(fn (self $method) => ['id' => $method->value, 'name' => $method->label()], $methods);
    }
}
