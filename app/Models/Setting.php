<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

/**
 * Configuración del negocio. Setting::get('gold_prices') devuelve lo guardado desde el panel
 * o, si nunca se cambió, el valor por defecto de config/lending.php → defaults.
 */
class Setting extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['key', 'value'];

    /** Valores ya leídos en esta petición (evita consultar la base varias veces). */
    private static array $loaded = [];

    protected function casts(): array
    {
        return ['value' => 'json'];
    }

    public static function get(string $key): mixed
    {
        if (! array_key_exists($key, self::$loaded)) {
            $setting = static::firstWhere('key', $key);
            self::$loaded[$key] = $setting ? $setting->value : config("lending.defaults.{$key}");
        }

        return self::$loaded[$key];
    }

    public static function put(string $key, mixed $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
        self::$loaded[$key] = $value;
    }

    /**
     * Toda la configuración con sus valores actuales.
     *
     * @return array<string, mixed>
     */
    public static function current(): array
    {
        return collect(array_keys(config('lending.defaults')))->mapWithKeys(fn (string $key) => [$key => static::get($key)])->all();
    }

    /**
     * Quilatajes de oro que se reciben, con su precio por gramo (null = sin precio), de menor a mayor.
     *
     * @return array<string, float|int|string|null>
     */
    public static function goldPrices(): array
    {
        return static::pricesFor('gold_prices');
    }

    /**
     * Leyes de plata que se reciben, con su precio por gramo (null = sin precio), de menor a mayor.
     *
     * @return array<string, float|int|string|null>
     */
    public static function silverPrices(): array
    {
        return static::pricesFor('silver_prices');
    }

    /**
     * @return array<string, float|int|string|null>
     */
    private static function pricesFor(string $key): array
    {
        return collect(static::get($key) ?? [])
            ->sortKeys(SORT_NUMERIC)
            ->mapWithKeys(fn ($price, $grade) => [(string) $grade => $price])
            ->all();
    }

    /** Limpia lo leído (lo usan las pruebas entre casos). */
    public static function flush(): void
    {
        self::$loaded = [];
    }
}
