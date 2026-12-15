<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Enums\InventoryStatus;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Sale;
use App\Models\Sequence;
use App\Support\Money;
use App\Support\PaymentSplit;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * VENTA AL CONTADO de artículos del inventario. Se cobra en efectivo, por QR o mixto, en la caja del vendedor.
 */
class SaleService
{
    public function __construct(private CashRegisterService $cash) {}

    /**
     * @param  list<string>  $itemCodes
     * @param  array{register?: string, expected_prices?: array<string, string>, customer_id?: ?int, buyer_name?: ?string, discount?: float|string|null, notes?: ?string, method?: ?string, cash_amount?: float|string|null, qr_amount?: float|string|null}  $data  method: forma de pago (sin ella, efectivo)
     */
    public function sell(array $itemCodes, array $data, CashRegister $register): Sale
    {
        return DB::transaction(function () use ($itemCodes, $data, $register) {
            $register = CashRegister::lockForUpdate()->findOrFail($register->id);
            if (! $register->isOpen() || (isset($data['register']) && $data['register'] !== $register->code)) {
                throw ValidationException::withMessages(['cash_register' => 'Tu caja cambió o se cerró. Revisá la caja antes de cobrar.']);
            }

            $items = InventoryItem::wherePublicCode($itemCodes)->orderBy('id')->lockForUpdate()->get();
            if ($items->isEmpty() || $items->count() !== count($itemCodes) || $items->contains(fn (InventoryItem $item) => $item->status !== InventoryStatus::Available)) {
                throw ValidationException::withMessages(['items' => 'Algún artículo ya no está disponible. Actualizá el carrito.']);
            }
            if (isset($data['expected_prices'])) {
                foreach ($items as $item) {
                    $expected = $data['expected_prices'][$item->code] ?? null;
                    if ($expected === null || Money::cents($expected) !== Money::cents($item->sale_price)) {
                        throw ValidationException::withMessages(['items' => "Cambió el precio de {$item->number}. Actualizá el carrito y revisá el total."]);
                    }
                }
            }

            $subtotal = $items->sum(fn (InventoryItem $item) => Money::cents($item->sale_price));
            if ($subtotal > 99_999_999_999_999) {
                throw ValidationException::withMessages(['items' => 'El subtotal supera el máximo por venta. Dividí los artículos en dos ventas.']);
            }
            $discount = Money::cents($data['discount'] ?? 0);
            if ($discount < 0 || $discount >= $subtotal) {
                throw ValidationException::withMessages(['discount' => 'El descuento debe ser menor al subtotal ('.Money::format($subtotal).').']);
            }

            $payment = PaymentSplit::resolve($data, $subtotal - $discount);

            if (isset($data['customer_id'])) {
                $customer = Customer::where('is_active', true)->lockForUpdate()->find($data['customer_id']);
                if (! $customer) {
                    throw ValidationException::withMessages(['customer' => 'El cliente ya no está activo. Elegí otro cliente.']);
                }
                $data['buyer_name'] = $customer->full_name;
            }

            $sale = Sale::create([
                'number' => Sequence::next('sale', 'VT'),
                'customer_id' => $data['customer_id'] ?? null,
                'buyer_name' => $data['buyer_name'] ?? null,
                'cash_register_id' => $register->id,
                'subtotal' => Money::amount($subtotal),
                'discount' => Money::amount($discount),
                'total' => Money::amount($subtotal - $discount),
                ...$payment->attributesForRecord(),
                'sold_at' => now(),
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($items as $item) {
                $sale->items()->create(['inventory_item_id' => $item->id, 'price' => $item->sale_price]);
                $item->update(['status' => InventoryStatus::Sold, 'sold_at' => now()]);
            }

            $this->cash->recordPayment($register, CashMovementType::Sale, $payment, "Venta {$sale->number}", $sale);

            return $sale;
        });
    }
}
