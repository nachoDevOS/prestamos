<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/**
 * active (vigente) → redeemed (rescatado: pagó todo y se llevó sus prendas)
 * active → forfeited (adjudicado: venció sin pagar, las prendas pasan al inventario para vender)
 * "Vencido" no es un estado: se calcula con la fecha límite y los días de gracia.
 */
enum PawnStatus: string
{
    use HasOptions;

    case Active = 'active';
    case Redeemed = 'redeemed';
    case Forfeited = 'forfeited';

    public function label(): string
    {
        return match ($this) {
            self::Active => 'Vigente',
            self::Redeemed => 'Rescatado',
            self::Forfeited => 'Adjudicado',
        };
    }

    public function tone(): string
    {
        return match ($this) {
            self::Active => 'blue',
            self::Redeemed => 'green',
            self::Forfeited => 'slate',
        };
    }
}
