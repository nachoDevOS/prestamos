<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Numeración correlativa de documentos. Sequence::next('loan', 'PD') → "PD-000001".
 * Bloquea la fila mientras incrementa: dos cajeros al mismo tiempo nunca reciben el mismo número.
 */
class Sequence extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['key', 'value'];

    public static function next(string $key, string $prefix, int $padding = 6): string
    {
        return DB::transaction(function () use ($key, $prefix, $padding) {
            $sequence = static::query()->lockForUpdate()->firstWhere('key', $key) ?? static::create(['key' => $key, 'value' => 0]);
            $sequence->increment('value');

            return $prefix.'-'.str_pad((string) $sequence->value, $padding, '0', STR_PAD_LEFT);
        });
    }
}
