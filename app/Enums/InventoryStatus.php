<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum InventoryStatus: string
{
    use HasOptions;

    case Available = 'available';
    case Sold = 'sold';

    public function label(): string
    {
        return match ($this) {
            self::Available => 'Disponible',
            self::Sold => 'Vendido',
        };
    }
}
