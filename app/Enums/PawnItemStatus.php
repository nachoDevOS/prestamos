<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum PawnItemStatus: string
{
    use HasOptions;

    case Pending = 'pending';
    case InCustody = 'in_custody';
    case Returned = 'returned';
    case Forfeited = 'forfeited';

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'Pendiente',
            self::InCustody => 'En custodia',
            self::Returned => 'Devuelta',
            self::Forfeited => 'En inventario',
        };
    }
}
