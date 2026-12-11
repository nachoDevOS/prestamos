<?php

namespace App\Support;

/**
 * DÍAS DE COBRO de la semana en formato ISO: 1 = lunes … 7 = domingo.
 * Uso: Weekdays::normalize(['6', 1, 1]) → [1, 6]   ·   Weekdays::label([1,2,3,4,5,6]) → "Lun a Sáb"
 */
class Weekdays
{
    /** De lunes a sábado: lo habitual en cobranza diaria. */
    public const MONDAY_TO_SATURDAY = [1, 2, 3, 4, 5, 6];

    public const NAMES = [1 => 'Lun', 2 => 'Mar', 3 => 'Mié', 4 => 'Jue', 5 => 'Vie', 6 => 'Sáb', 7 => 'Dom'];

    /**
     * Lista ordenada y sin repetidos; si queda vacía, de lunes a sábado.
     *
     * @param  array<int, int|string>|null  $weekdays
     * @return list<int>
     */
    public static function normalize(?array $weekdays): array
    {
        $days = array_values(array_unique(array_filter(array_map('intval', $weekdays ?? []), fn (int $day) => $day >= 1 && $day <= 7)));
        sort($days);

        return $days ?: self::MONDAY_TO_SATURDAY;
    }

    /**
     * Texto corto: "Todos los días", "Lun a Sáb", "Lun, Mié, Vie".
     *
     * @param  array<int, int|string>|null  $weekdays
     */
    public static function label(?array $weekdays): string
    {
        $days = self::normalize($weekdays);
        if (count($days) === 7) {
            return 'Todos los días';
        }
        $consecutive = count($days) > 2 && $days === range($days[0], end($days));

        return $consecutive
            ? self::NAMES[$days[0]].' a '.self::NAMES[end($days)]
            : implode(', ', array_map(fn (int $day) => self::NAMES[$day], $days));
    }
}
