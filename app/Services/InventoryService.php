<?php

namespace App\Services;

use App\Enums\InventoryOrigin;
use App\Enums\InventoryStatus;
use App\Models\InventoryItem;
use App\Models\Sequence;
use App\Support\Money;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    /**
     * @param  array{name:string, description?:?string, pawn_category:int|string, cost:numeric, sale_price:int|string, quantity:int|string}  $data
     * @return Collection<int, InventoryItem>
     */
    public function registerManual(array $data, ?string $photoPath): Collection
    {
        return DB::transaction(function () use ($data, $photoPath): Collection {
            $attributes = $this->manualAttributes($data) + [
                'origin' => InventoryOrigin::Manual,
                'pawn_item_id' => null,
                'status' => InventoryStatus::Available,
                'photo' => $photoPath,
            ];

            $items = collect();
            for ($unit = 0; $unit < $data['quantity']; $unit++) {
                $items->push(InventoryItem::create($attributes + ['number' => Sequence::next('inventory', 'IN')]));
            }

            return $items;
        });
    }

    /** @param  array{name:string, description?:?string, pawn_category:int|string, cost:numeric, sale_price:int|string, remove_photo?:bool}  $data */
    public function updateManual(InventoryItem $item, array $data, ?string $photoPath): void
    {
        DB::transaction(function () use ($item, $data, $photoPath): void {
            $locked = $this->lockManual($item);
            $locked->update($this->manualAttributes($data) + [
                'photo' => $photoPath ?? (($data['remove_photo'] ?? false) ? null : $locked->photo),
            ]);
        });
    }

    public function remove(InventoryItem $item): void
    {
        DB::transaction(function () use ($item): void {
            $this->lockManual($item)->delete();
        });
    }

    private function lockManual(InventoryItem $item): InventoryItem
    {
        $locked = InventoryItem::lockForUpdate()->findOrFail($item->id);
        if ($locked->origin !== InventoryOrigin::Manual) {
            throw ValidationException::withMessages(['item' => 'Solo se pueden editar o dar de baja artículos manuales.']);
        }
        if ($locked->status !== InventoryStatus::Available) {
            throw ValidationException::withMessages(['item' => 'El artículo ya se vendió.']);
        }

        return $locked;
    }

    /**
     * @param  array{name:string, description?:?string, pawn_category:int|string, cost:numeric, sale_price:int|string}  $data
     * @return array{name:string, description:?string, pawn_category_id:int, cost:string, sale_price:string}
     */
    private function manualAttributes(array $data): array
    {
        return [
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'pawn_category_id' => (int) $data['pawn_category'],
            'cost' => Money::amount(Money::cents($data['cost'])),
            'sale_price' => Money::amount(Money::cents($data['sale_price'])),
        ];
    }
}
