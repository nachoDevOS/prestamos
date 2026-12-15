<?php

namespace App\Support;

/**
 * LÍMITE DE SUBIDA leído de config/uploads.php (UPLOAD_MAX_MB del .env): vale para fotos y archivos.
 * Uso en validación:  'photo' => ['nullable', 'image', UploadLimits::rule()]
 * Mensajes en MB:     UploadLimits::messages(['photo' => 'La foto'])
 */
final class UploadLimits
{
    public static function megabytes(): int
    {
        return max(1, (int) config('uploads.max_mb'));
    }

    /** Regla "max:" de Laravel (en kilobytes). */
    public static function rule(): string
    {
        return 'max:'.(self::megabytes() * 1024);
    }

    /**
     * Mensajes "no puede pesar más de N MB" para los campos indicados: ['photo' => 'La foto'].
     *
     * @param  array<string, string>  $fields
     * @return array<string, string>
     */
    public static function messages(array $fields): array
    {
        return collect($fields)->mapWithKeys(fn (string $label, string $field) => [
            "{$field}.max" => "{$label} no puede pesar más de ".self::megabytes().' MB.',
        ])->all();
    }

    /**
     * Límite que reciben las pantallas para avisar antes de enviar.
     *
     * @return array{max_mb: int}
     */
    public static function forPages(): array
    {
        return ['max_mb' => self::megabytes()];
    }
}
