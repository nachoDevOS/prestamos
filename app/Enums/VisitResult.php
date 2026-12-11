<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/** Resultado de la visita del cobrador al cliente. */
enum VisitResult: string
{
    use HasOptions;

    case Paid = 'paid';
    case Promise = 'promise';
    case Absent = 'absent';
    case Refused = 'refused';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Paid => 'Pagó',
            self::Promise => 'Promesa de pago',
            self::Absent => 'No estaba',
            self::Refused => 'Se negó a pagar',
            self::Other => 'Otro',
        };
    }

    public function tone(): string
    {
        return match ($this) {
            self::Paid => 'green',
            self::Promise => 'blue',
            self::Absent => 'amber',
            self::Refused => 'red',
            self::Other => 'slate',
        };
    }

    /**
     * Resultados que se eligen a mano: "Pagó" lo pone el sistema al registrar un cobro.
     *
     * @return list<array{id: string, name: string}>
     */
    public static function manual(): array
    {
        return array_values(array_filter(self::options(), fn (array $option) => $option['id'] !== self::Paid->value));
    }
}
