<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Enums\InventoryStatus;
use App\Models\CashRegister;
use App\Models\InventoryItem;
use App\Models\Sale;
use App\Models\Sequence;
use App\Support\Money;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * VENTA AL CONTADO de artículos del inventario. El dinero entra a la caja del vendedor.
 */
class SaleService
{
    public function __construct(private CashRegisterService $cash) {}

    /**
     * @param  list<string>  $itemCodes
     * @param  array{customer_id?: ?int, buyer_name?: ?string, discount?: float|string|null, notes?: ?string}  $data
     */
    public function sell(array $itemCodes, array $data, CashRegister $register): Sale
    {
        return DB::transaction(function () use ($itemCodes, $data, $register) {
            $items = InventoryItem::whereIn('code', $itemCodes)->lockForUpdate()->get();
            if ($items->count() !== count(array_unique($itemCodes)) || $items->contains(fn (InventoryItem $item) => $item->status !== InventoryStatus::Available)) {
                throw ValidationException::withMessages(['items' => 'Algún artículo ya no está disponible.']);
            }

            $subtotal = $items->sum(fn (InventoryItem $item) => Money::cents($item->sale_price));
            $discount = Money::cents($data['discount'] ?? 0);
            if ($discount < 0 || $discount >= $subtotal) {
                throw ValidationException::withMessages(['discount' => 'El descuento debe ser menor al subtotal ('.Money::format($subtotal).').']);
            }

            $sale = Sale::create([
                'number' => Sequence::next('sale', 'VT'),
                'customer_id' => $data['customer_id'] ?? null,
                'buyer_name' => $data['buyer_name'] ?? null,
                'cash_register_id' => $register->id,
                'subtotal' => Money::amount($subtotal),
                'discount' => Money::amount($discount),
                'total' => Money::amount($subtotal - $discount),
                'sold_at' => now(),
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($items as $item) {
                $sale->items()->create(['inventory_item_id' => $item->id, 'price' => $item->sale_price]);
                $item->update(['status' => InventoryStatus::Sold, 'sold_at' => now()]);
            }

            $this->cash->record($register, CashMovementType::Sale, $subtotal - $discount, "Venta {$sale->number}", $sale);

            return $sale;
        });
    }
}
