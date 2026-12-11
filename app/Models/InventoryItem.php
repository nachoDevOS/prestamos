<?php

namespace App\Models;

use App\Enums\InventoryStatus;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Artículo a la venta: prenda adjudicada de un empeño vencido. */
class InventoryItem extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = ['number', 'pawn_item_id', 'pawn_category_id', 'name', 'description', 'cost', 'sale_price', 'photo', 'status', 'sold_at'];

    protected function casts(): array
    {
        return [
            'status' => InventoryStatus::class,
            'cost' => 'decimal:2',
            'sale_price' => 'decimal:2',
            'sold_at' => 'datetime',
        ];
    }

    public function pawnItem(): BelongsTo
    {
        return $this->belongsTo(PawnItem::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(PawnCategory::class, 'pawn_category_id')->withTrashed();
    }

    /** @param  Builder<self>  $query */
    public function scopeAvailable(Builder $query): void
    {
        $query->where('status', InventoryStatus::Available);
    }
}
