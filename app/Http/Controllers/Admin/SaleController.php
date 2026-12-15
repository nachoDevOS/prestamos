<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Setting;
use App\Services\CashRegisterService;
use App\Services\SaleService;
use App\Support\Money;
use App\Support\PaymentSplit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SaleController extends Controller
{
    public function __construct(private SaleService $sales, private CashRegisterService $cash) {}

    public function pos(Request $request): Response
    {
        $data = $request->validate([
            'cart' => ['sometimes', 'array', 'list'],
            'cart.*' => ['string', 'size:16', 'distinct'],
        ]);
        $codes = $data['cart'] ?? [];
        $cart = $codes ? InventoryItem::available()->wherePublicCode($codes)
            ->with(['category:id,name', 'pawnItem:id,quantity'])->get()->map($this->saleProduct(...)) : collect();

        return Inertia::render('admin/sales/pos', [
            'initialCart' => $cart,
            'unavailableCount' => count($codes) - $cart->count(),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
        ]);
    }

    public function search(Request $request): JsonResponse
    {
        abort_unless($this->cash->openFor($request->user()), 403);
        $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $term = $request->string('q')->trim()->toString();
        if ($term === '') {
            return response()->json([]);
        }

        $products = InventoryItem::available()->search($term)
            ->with(['category:id,name', 'pawnItem:id,quantity'])
            ->withExists(['publicCode as exact_code' => fn (Builder $query) => $query->where('code', strtoupper($term))])
            ->orderByDesc('exact_code')
            ->orderByRaw('CASE WHEN UPPER(number) = ? THEN 0 ELSE 1 END', [strtoupper($term)])
            ->latest('id')->limit(20)->get()->map($this->saleProduct(...));

        return response()->json($products);
    }

    public function customers(Request $request): JsonResponse
    {
        $request->validate(['q' => ['nullable', 'string', 'max:100']]);

        return response()->json(Customer::where('is_active', true)
            ->search($request->string('q')->toString())->orderBy('first_last_name')->limit(10)
            ->get()->map(fn (Customer $customer) => $customer->only(['code', 'full_name', 'document', 'photo_thumb'])));
    }

    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'per_page' => ['nullable', 'integer'],
        ]);

        $query = Sale::withCount('items')->with([
            'registeredBy:id,name',
            'items' => fn (HasMany $items) => $items->orderBy('id')->limit(3)->with('inventoryItem:id,name'),
        ]);
        if ($request->filled('search')) {
            $term = '%'.$filters['search'].'%';
            $query->where(fn (Builder $sale) => $sale->where('number', 'like', $term)
                ->orWhere('buyer_name', 'like', $term)
                ->orWhereHas('items.inventoryItem', fn (Builder $item) => $item
                    ->where('name', 'like', $term)->orWhere('number', 'like', $term)));
        }
        if ($request->filled('from')) {
            $query->where('sold_at', '>=', $request->date('from')->startOfDay());
        }
        if ($request->filled('to')) {
            $query->where('sold_at', '<', $request->date('to')->startOfDay()->addDay());
        }

        $sales = $query->latest('sold_at')->latest('id')->paginate($this->perPage($request))->withQueryString()
            ->through(fn (Sale $sale) => [
                ...$sale->only(['code', 'number', 'sold_at', 'buyer_name', 'total']),
                'item_count' => $sale->items_count,
                'item_names' => $sale->items->pluck('inventoryItem.name'),
                'method' => $sale->method->label(),
                'seller' => $sale->registeredBy?->name,
            ]);
        $now = now();
        $today = Sale::whereBetween('sold_at', [$now->copy()->startOfDay(), $now->copy()->endOfDay()]);
        $month = Sale::whereBetween('sold_at', [$now->copy()->startOfMonth(), $now->copy()->endOfMonth()]);

        return Inertia::render('admin/sales/index', [
            'sales' => $sales,
            'filters' => $filters,
            'stats' => [
                'today_count' => $today->count(),
                'today_total' => Money::amount(Money::cents($today->sum('total'))),
                'month_total' => Money::amount(Money::cents($month->sum('total'))),
            ],
        ]);
    }

    /** @return array{code:string, number:string, name:string, description:?string, sale_price:string, photo:?string, category:?string, origin:string, origin_label:string, origin_tone:string, quantity:int} */
    private function saleProduct(InventoryItem $item): array
    {
        return [
            ...$item->only(['code', 'number', 'name', 'description', 'sale_price', 'photo']),
            'category' => $item->category?->name,
            'origin' => $item->origin->value,
            'origin_label' => $item->origin->label(),
            'origin_tone' => $item->origin->tone(),
            'quantity' => $item->pawnItem?->quantity ?? 1,
        ];
    }

    /** POST /admin/sales — Venta al contado de uno o más artículos. */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'list', 'min:1'],
            'items.*' => ['required', 'string', 'size:16', 'distinct'],
            'register' => ['sometimes', 'required', 'string', 'size:16'],
            'expected_prices' => ['sometimes', 'array'],
            'expected_prices.*' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'customer' => ['nullable', 'string', 'size:16', Customer::publicCodeRule(Customer::where('is_active', true))],
            'buyer_name' => ['nullable', 'string', 'max:120'],
            'discount' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'notes' => ['nullable', 'string', 'max:500'],
            ...PaymentSplit::rules(),
        ], [], ['items' => 'artículos', 'customer' => 'cliente', 'buyer_name' => 'comprador', 'discount' => 'descuento', ...PaymentSplit::attributes()]);

        if (isset($data['customer'])) {
            $data['customer_id'] = Customer::wherePublicCode($data['customer'])->value('id')
                ?? throw ValidationException::withMessages(['customer' => 'El cliente ya no está disponible.']);
        }
        $sale = $this->sales->sell($data['items'], $data, $this->cash->requireOpenFor($request->user()));

        $response = to_route('admin.pos')
            ->with('success', "Venta {$sale->number} registrada por ".Money::format(Money::cents($sale->total)).' · '.$sale->paymentSplit()->description().'.');

        return $request->user()->can('ventas.ver') ? $response->with('receipt', route('admin.sales.receipt', $sale)) : $response;
    }

    public function receipt(Sale $sale): Response
    {
        $sale->load(['items.inventoryItem', 'registeredBy:id,name']);

        return Inertia::render('admin/receipt', [
            'receipt' => [
                'title' => 'Recibo de venta',
                'number' => $sale->number,
                'date' => $sale->sold_at,
                'voided' => false,
                'customer' => $sale->buyer_name ?? 'Venta al público',
                'document' => null,
                'lines' => [
                    ...$sale->items->map(fn (SaleItem $line) => [
                        'label' => $line->inventoryItem->number.' · '.$line->inventoryItem->name,
                        'value' => Money::format(Money::cents($line->price)),
                    ]),
                    ...((float) $sale->discount > 0 ? [
                        ['label' => 'Subtotal', 'value' => Money::format(Money::cents($sale->subtotal))],
                        ['label' => 'Descuento', 'value' => '−'.Money::format(Money::cents($sale->discount))],
                    ] : []),
                    ['label' => 'Forma de pago', 'value' => $sale->paymentSplit()->description()],
                ],
                'total' => $sale->total,
                'cashier' => $sale->registeredBy?->name,
            ],
            'company' => Setting::current(),
        ]);
    }
}
