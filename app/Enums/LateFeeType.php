<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/** Cómo se calcula la mora de una cuota atrasada, por cada día de atraso. */
enum LateFeeType: string
{
    use HasOptions;

    /** Monto fijo por día (ej: Bs 2 por día). */
    case Fixed = 'fixed';
    /** Porcentaje de la cuota por día (ej: 1 % de la cuota por día). */
    case Percent = 'percent';
    /** Sin recargo: las cuotas atrasadas solo figuran como vencidas. */
    case None = 'none';

    public function label(): string
    {
        return match ($this) {
            self::Fixed => 'Monto fijo por día',
            self::Percent => '% de la cuota por día',
            self::None => 'Sin mora',
        };
    }
}
