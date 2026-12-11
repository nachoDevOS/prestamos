<?php

namespace App\Enums\Concerns;

/**
 * Opciones de un enum para los selectores de React: [{ id: 'daily', name: 'Diario' }, …].
 * El enum debe tener el método label().
 */
trait HasOptions
{
    /**
     * @return list<array{id: string, name: string}>
     */
    public static function options(): array
    {
        return array_map(fn (self $case) => ['id' => $case->value, 'name' => $case->label()], self::cases());
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
