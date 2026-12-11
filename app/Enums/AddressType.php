<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/** Lugares donde el cobrador puede encontrar al cliente (además del domicilio de su ficha). */
enum AddressType: string
{
    use HasOptions;

    case Home = 'home';
    case Business = 'business';
    case Work = 'work';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Home => 'Domicilio',
            self::Business => 'Negocio',
            self::Work => 'Trabajo',
            self::Other => 'Otro',
        };
    }
}
