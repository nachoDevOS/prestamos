<?php

namespace App\Support;

/**
 * DINERO EN CENTAVOS. Los cálculos se hacen con enteros (centavos) para no arrastrar errores de float:
 *   Money::cents('12.35') → 1235   ·   Money::amount(1235) → '12.35' (lo que se guarda en la columna decimal)
 */
final class Money
{
    public static function cents(int|float|string|null $amount): int
    {
        return (int) round(((float) $amount) * 100);
    }

    public static function amount(int $cents): string
    {
        return number_format($cents / 100, 2, '.', '');
    }

    /** Para mostrar en mensajes: Money::format(123450) → "Bs 1.234,50" */
    public static function format(int $cents): string
    {
        return 'Bs '.number_format($cents / 100, 2, ',', '.');
    }
}
