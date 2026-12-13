<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Database\Factories\CodeFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Code extends Model
{
    use Auditable;

    /** @use HasFactory<CodeFactory> */
    use HasFactory;

    protected $table = 'code';

    protected $fillable = ['code'];

    protected $hidden = ['id', 'codeable_type', 'codeable_id'];

    public function codeable(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }

    /** Alfabeto sin I, L, O ni U. El índice único reserva también los códigos eliminados. */
    public static function generate(): string
    {
        $alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        $code = '';
        for ($i = 0; $i < 16; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $code;
    }
}
