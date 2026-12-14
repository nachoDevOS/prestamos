<?php

namespace App\Support;

use NumberFormatter;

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

    /** Importe del contrato en literal y centésimos. */
    public static function literal(int $cents): ?string
    {
        if (! class_exists(NumberFormatter::class)) {
            return null;
        }

        $formatter = new NumberFormatter('es_BO', NumberFormatter::SPELLOUT);
        $formatter->setTextAttribute(NumberFormatter::DEFAULT_RULESET, '%spellout-cardinal-masculine');
        $whole = intdiv($cents, 100);
        $words = $formatter->format($whole, NumberFormatter::TYPE_INT64);
        if ($words === false) {
            return null;
        }

        $unit = $whole === 1 ? 'boliviano' : 'bolivianos';
        $link = $whole !== 0 && $whole % 1000000 === 0 ? ' de ' : ' ';

        return sprintf('%s%s%s con %02d/100', $words, $link, $unit, $cents % 100);
    }
}
