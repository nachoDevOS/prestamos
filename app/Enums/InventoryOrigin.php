<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum InventoryOrigin: string
{
    use HasOptions;

    case Pawn = 'pawn';
    case Manual = 'manual';

    public function label(): string
    {
        return match ($this) {
            self::Pawn => 'Empeño',
            self::Manual => 'Manual',
        };
    }

    public function tone(): string
    {
        return match ($this) {
            self::Pawn => 'violet',
            self::Manual => 'blue',
        };
    }
}
