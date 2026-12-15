<?php

namespace App\Http\Controllers\Admin;

use App\Enums\InventoryOrigin;
use App\Enums\InventoryStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\InventoryItemRequest;
use App\Models\InventoryItem;
use App\Models\PawnCategory;
use App\Models\Sale;
use App\Services\CashRegisterService;
use App\Services\InventoryService;
use App\Support\Money;
use App\Support\SalePrice;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function __construct(private CashRegisterService $cash, private InventoryService $inventory) {}

    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'category', 'origin', 'per_page']);
        $status = $filters['status'] ?? InventoryStatus::Available->value;
        $showReceipts = $status === InventoryStatus::Sold->value && $request->user()->can('ventas.ver');

        $canViewPawn = $request->user()->can('empenos.ver');
        $items = InventoryItem::with(['category:id,name', 'pawnItem:id,pawn_id', 'pawnItem.pawn:id,number'])
            ->when($showReceipts, fn (Builder $query) => $query->with('sale:sales.id'))
            ->search($request->string('search')->toString())
            ->where('status', $status)
            ->when($request->enum('origin', InventoryOrigin::class), fn (Builder $q, InventoryOrigin $origin) => $q->where('origin', $origin))
            ->when($filters['category'] ?? null, fn (Builder $q, string $category) => $q->where('pawn_category_id', $category))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (InventoryItem $item) => [
                ...$item->only(['code', 'number', 'name', 'description', 'cost', 'sale_price', 'photo', 'sold_at', 'created_at']),
                'category' => $item->category?->name,
                'pawn_category' => $item->pawn_category_id,
                'origin' => $item->origin->value,
                'origin_label' => $item->origin->label(),
                'origin_tone' => $item->origin->tone(),
                'pawn_number' => $item->pawnItem?->pawn?->number,
                'pawn_code' => $canViewPawn ? $item->pawnItem?->pawn?->code : null,
                'status' => $item->status->value,
                'status_label' => $item->status->label(),
                'sale_code' => $showReceipts ? $item->sale?->code : null,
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
                'sold_month' => $request->user()->can('ventas.ver') ? Money::amount(Money::cents(Sale::where('sold_at', '>=', now()->startOfMonth())->sum('total'))) : null,
            ],
            'statuses' => InventoryStatus::options(),
            'origins' => InventoryOrigin::options(),
            'categories' => PawnCategory::orderBy('name')->get(['id', 'name', 'is_active']),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
        ]);
    }

    public function store(InventoryItemRequest $request): RedirectResponse
    {
        $items = $this->inventory->registerManual($request->validated(), $this->storeImage($request, 'photo', 'inventory'));
        $first = $items->first()->number;
        $last = $items->last()->number;

        return back()->with('success', $items->count() === 1
            ? "Se registró el artículo {$first}."
            : "Se registraron {$items->count()} artículos: {$first} a {$last}.");
    }

    public function updateManual(InventoryItemRequest $request, InventoryItem $inventoryItem): RedirectResponse
    {
        $this->inventory->updateManual($inventoryItem, $request->validated(), $this->storeImage($request, 'photo', 'inventory'));

        return back()->with('success', "Se actualizó el artículo {$inventoryItem->number}.");
    }

    public function destroy(InventoryItem $inventoryItem): RedirectResponse
    {
        $this->inventory->remove($inventoryItem);

        return back()->with('success', "Se dio de baja el artículo {$inventoryItem->number}.");
    }

    public function update(Request $request, InventoryItem $inventoryItem): RedirectResponse
    {
        $data = $request->validate(['sale_price' => ['required', new SalePrice]], [], ['sale_price' => 'precio de venta']);
        DB::transaction(function () use ($inventoryItem, $data): void {
            $item = InventoryItem::lockForUpdate()->findOrFail($inventoryItem->id);
            if ($item->status !== InventoryStatus::Available) {
                throw ValidationException::withMessages(['sale_price' => 'El artículo ya se vendió.']);
            }
            $item->update(['sale_price' => Money::amount(Money::cents($data['sale_price']))]);
        });

        return back()->with('success', 'Precio actualizado.');
    }
}
