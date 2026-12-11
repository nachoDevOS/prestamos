<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Punto GPS enviado por la app del cobrador. */
class CollectorLocation extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['user_id', 'latitude', 'longitude', 'accuracy', 'battery', 'recorded_at'];

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime', 'battery' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
