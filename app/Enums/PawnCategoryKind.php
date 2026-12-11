<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/** Tipo de prenda: define qué datos se piden al tasarla. */
enum PawnCategoryKind: string
{
    use HasOptions;

    /** Se tasa por peso (gramos) y quilataje con el precio del oro de Configuración. */
    case Jewelry = 'jewelry';
    /** Se tasa por peso (gramos) y ley (900, 925, 950) con el precio de la plata de Configuración. */
    case Silver = 'silver';
    case Electronics = 'electronics';
    case Vehicle = 'vehicle';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Jewelry => 'Joyas (oro)',
            self::Silver => 'Joyas (plata)',
            self::Electronics => 'Electrónicos',
            self::Vehicle => 'Vehículos',
            self::Other => 'Otros artículos',
        };
    }

    /** Oro o plata: se pide el peso de cada prenda. */
    public function isPreciousMetal(): bool
    {
        return in_array($this, [self::Jewelry, self::Silver], true);
    }
}
