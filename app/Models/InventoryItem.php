<?php

namespace App\Models;

use App\Enums\InventoryOrigin;
use App\Enums\InventoryStatus;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOneThrough;

/** Unidad a la venta registrada a mano o adjudicada desde un empeño. */
class InventoryItem extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = ['number', 'origin', 'pawn_item_id', 'pawn_category_id', 'name', 'description', 'cost', 'sale_price', 'photo', 'status', 'sold_at'];

    protected function casts(): array
    {
        return [
            'origin' => InventoryOrigin::class,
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

    public function sale(): HasOneThrough
    {
        return $this->hasOneThrough(Sale::class, SaleItem::class, 'inventory_item_id', 'id', 'id', 'sale_id');
    }

    /** @param  Builder<self>  $query */
    public function scopeAvailable(Builder $query): void
    {
        $query->where('status', InventoryStatus::Available);
    }

    /** @param  Builder<self>  $query */
    public function scopeSearch(Builder $query, ?string $search): void
    {
        if (blank($search)) {
            return;
        }

        $term = trim($search);
        $query->where(fn (Builder $match) => $match
            ->where('name', 'like', "%{$term}%")
            ->orWhere('number', 'like', "%{$term}%")
            ->orWhere('description', 'like', "%{$term}%")
            ->orWhereHas('publicCode', fn (Builder $code) => $code->where('code', strtoupper($term))));
    }
}
