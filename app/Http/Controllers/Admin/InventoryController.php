<?php

namespace App\Http\Controllers\Admin;

use App\Enums\InventoryStatus;
use App\Http\Controllers\Controller;
use App\Models\InventoryItem;
use App\Models\PawnCategory;
use App\Models\Sale;
use App\Services\CashRegisterService;
use App\Services\SaleService;
use App\Support\Money;
use App\Support\PaymentSplit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * INVENTARIO Y VENTAS: prendas adjudicadas a la venta.
 * Permisos: inventario.ver · inventario.editar (precio) · inventario.crear (vender)
 */
class InventoryController extends Controller
{
    public function __construct(private SaleService $sales, private CashRegisterService $cash) {}

    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'category', 'per_page']);

        $items = InventoryItem::with('category:id,name')
            ->when($filters['search'] ?? null, fn (Builder $q, string $search) => $q->where(fn (Builder $w) => $w
                ->where('name', 'like', "%{$search}%")->orWhere('number', 'like', "%{$search}%")->orWhere('description', 'like', "%{$search}%")))
            ->where('status', $filters['status'] ?? InventoryStatus::Available->value)
            ->when($filters['category'] ?? null, fn (Builder $q, string $category) => $q->where('pawn_category_id', $category))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (InventoryItem $item) => [
                ...$item->only(['code', 'number', 'name', 'description', 'cost', 'sale_price', 'photo', 'sold_at', 'created_at']),
                'category' => $item->category?->name,
                'status' => $item->status->value,
                'status_label' => $item->status->label(),
                'margin' => Money::amount(Money::cents($item->sale_price) - Money::cents($item->cost)),
            ]);

        $available = InventoryItem::available();

        return Inertia::render('admin/inventory/index', [
            'items' => $items,
            'filters' => $filters,
            'stats' => [
                'available' => (clone $available)->count(),
                'cost' => Money::amount(Money::cents((clone $available)->sum('cost'))),
                'value' => Money::amount(Money::cents((clone $available)->sum('sale_price'))),
                'sold_month' => Money::amount(Money::cents(Sale::where('sold_at', '>=', now()->startOfMonth())->sum('total'))),
            ],
            'statuses' => InventoryStatus::options(),
            'categories' => PawnCategory::orderBy('name')->get(['id', 'name']),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
        ]);
    }

    public function update(Request $request, InventoryItem $inventoryItem): RedirectResponse
    {
        $data = $request->validate(['sale_price' => ['required', 'numeric', 'min:1']], [], ['sale_price' => 'precio de venta']);
        $inventoryItem->update(['sale_price' => Money::amount(Money::cents($data['sale_price']))]);

        return back()->with('success', 'Precio actualizado.');
    }

    /** POST /admin/sales — Venta al contado de uno o más artículos. */
    public function sell(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string', Rule::exists('inventory_items', 'code')],
            'buyer_name' => ['nullable', 'string', 'max:120'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            ...PaymentSplit::rules(),
        ], [], ['items' => 'artículos', 'buyer_name' => 'comprador', 'discount' => 'descuento', ...PaymentSplit::attributes()]);

        $sale = $this->sales->sell($data['items'], $data, $this->cash->requireOpenFor($request->user()));

        return back()->with('success', "Venta {$sale->number} registrada por ".Money::format(Money::cents($sale->total)).' · '.$sale->paymentSplit()->description().'.');
    }
}
