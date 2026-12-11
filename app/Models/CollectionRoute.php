<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Database\Factories\CollectionRouteFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Ruta de cobranza: una zona con su cobrador asignado. */
class CollectionRoute extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<CollectionRouteFactory> */
    use HasFactory;

    protected $fillable = ['name', 'color', 'description', 'collector_id', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function collector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collector_id')->withTrashed();
    }

    public function loans(): HasMany
    {
        return $this->hasMany(Loan::class);
    }
}
