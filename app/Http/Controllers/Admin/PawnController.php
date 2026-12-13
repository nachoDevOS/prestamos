<?php

namespace App\Http\Controllers\Admin;

use App\Enums\PawnCategoryKind;
use App\Enums\PawnStatus;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Pawn;
use App\Models\PawnCategory;
use App\Models\PawnInterest;
use App\Models\PawnItem;
use App\Models\PawnPayment;
use App\Models\Setting;
use App\Services\CashRegisterService;
use App\Services\PawnInterestSchedule;
use App\Services\PawnService;
use App\Support\Money;
use App\Support\PaymentSplit;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * EMPEÑOS: recibir prendas y prestar, cobrar interés, amortizar, rescatar y adjudicar vencidos.
 * Permisos: empenos.ver · empenos.crear · empenos.cobrar · empenos.adjudicar
 * Cálculos en App\Services\PawnService.
 */
class PawnController extends Controller
{
    public function __construct(private PawnService $pawns, private CashRegisterService $cash) {}

    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'category', 'per_page']);
        $today = today()->toDateString();

        $pawns = Pawn::with(['customer', 'items.category:id,name,kind'])
            ->search($filters['search'] ?? null)
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => match ($status) {
                'expired' => $q->expired(),
                'due' => $q->where('status', PawnStatus::Active)->whereDate('due_date', '<', $today)->whereNotIn('id', Pawn::expired()->select('id')),
                'due_soon' => $q->where('status', PawnStatus::Active)->whereDate('due_date', '>=', $today)->whereDate('due_date', '<=', today()->addDays(7)),
                default => $q->where('status', $status),
            })
            ->when($filters['category'] ?? null, fn (Builder $q, string $category) => $q->whereHas('items', fn (Builder $i) => $i->where('pawn_category_id', $category)))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (Pawn $pawn) => $this->row($pawn));

        $active = Pawn::where('status', PawnStatus::Active);

        return Inertia::render('admin/pawns/index', [
            'pawns' => $pawns,
            'filters' => $filters,
            'stats' => [
                'active' => (clone $active)->count(),
                'capital' => Money::amount(Money::cents((clone $active)->sum('principal_balance'))),
                'due_soon' => (clone $active)->whereDate('due_date', '>=', $today)->whereDate('due_date', '<=', today()->addDays(7))->count(),
                'expired' => Pawn::expired()->count(),
            ],
            'statuses' => [
                ...PawnStatus::options(),
                ['id' => 'due_soon', 'name' => 'Vencen en 7 días'],
                ['id' => 'due', 'name' => 'Vencidos (en gracia)'],
                ['id' => 'expired', 'name' => 'Para adjudicar'],
            ],
            'categories' => PawnCategory::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('admin/pawns/create', [
            'categories' => PawnCategory::where('is_active', true)->orderBy('name')->get()->map(fn (PawnCategory $category) => [
                ...$category->only(['id', 'name', 'monthly_interest_rate', 'loan_to_value', 'grace_days', 'features']),
                'kind' => $category->kind->value,
                'kind_label' => $category->kind->label(),
            ]),
            'goldPrices' => Setting::goldPrices(),
            'silverPrices' => Setting::silverPrices(),
            'cashRegister' => ($register = $this->cash->openFor(request()->user()))
                ? [...$register->only(['code', 'number']), 'balance' => Money::amount($register->balanceCents())]
                : null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'customer' => ['required', 'string', Customer::publicCodeRule(Customer::where('is_active', true))],
            'principal' => ['required', 'numeric', 'min:1'],
            'term_months' => ['required', 'integer', 'min:1', 'max:24'],
            'disbursed_at' => ['required', 'date', 'before_or_equal:today'],
            'storage_location' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:30'],
            'items.*.pawn_category_id' => ['required', Rule::exists('pawn_categories', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'items.*.description' => ['required', 'string', 'max:255'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'items.*.weight_grams' => ['nullable', 'numeric', 'min:0.01', 'max:100000'],
            'items.*.karat' => ['nullable', 'integer', Rule::in(array_keys(Setting::goldPrices()))],
            'items.*.silver_purity' => ['nullable', 'integer', Rule::in(array_keys(Setting::silverPrices()))],
            'items.*.features' => ['nullable', 'array'],
            'items.*.features.*' => ['nullable', 'string', 'max:120'],
            'items.*.appraised_value' => ['required', 'numeric', 'min:1'],
            'items.*.loan_amount' => ['required', 'numeric', 'min:0.01'],
            'items.*.photo' => ['nullable', 'image', 'max:4096'],
        ], [], [
            'customer' => 'cliente', 'principal' => 'monto a prestar', 'term_months' => 'plazo', 'disbursed_at' => 'fecha del préstamo',
            'items' => 'prendas', 'items.*.description' => 'descripción', 'items.*.appraised_value' => 'avalúo', 'items.*.loan_amount' => 'monto a prestar',
            'items.*.pawn_category_id' => 'categoría', 'items.*.weight_grams' => 'peso', 'items.*.silver_purity' => 'ley de la plata', 'items.*.photo' => 'foto',
        ]);

        // Joyas: peso y quilataje (oro) o ley (plata) obligatorios
        $kinds = PawnCategory::whereIn('id', array_column($data['items'], 'pawn_category_id'))->pluck('kind', 'id');
        foreach ($data['items'] as $index => $item) {
            $kind = $kinds[$item['pawn_category_id']] ?? null;
            if ($kind === PawnCategoryKind::Jewelry && (empty($item['weight_grams']) || empty($item['karat']))) {
                return back()->withErrors(["items.{$index}.weight_grams" => 'Para joyas de oro indica el peso y el quilataje.'])->withInput();
            }
            if ($kind === PawnCategoryKind::Silver && (empty($item['weight_grams']) || empty($item['silver_purity']))) {
                return back()->withErrors(["items.{$index}.weight_grams" => 'Para joyas de plata indica el peso y la ley.'])->withInput();
            }
        }

        $register = $this->cash->requireOpenFor($request->user());
        $items = collect($data['items'])->map(fn (array $item, int $index) => [
            ...$item,
            'photo' => fn (): ?string => $this->storeImage($request, "items.{$index}.photo", 'pawns'),
        ])->all();

        $pawn = $this->pawns->create(Customer::wherePublicCode($data['customer'])->firstOrFail(), $items, $data, $register);

        return to_route('admin.pawns.show', $pawn)->with('success', "Empeño {$pawn->number} registrado. Entrega ".Money::format(Money::cents($pawn->principal)).' al cliente.');
    }

    public function show(Request $request, Pawn $pawn, PawnInterestSchedule $schedule): Response
    {
        $pawn = $schedule->refresh($pawn);
        $pawn->load(['interests.payment:id,number,paid_at', 'customer', 'items.category:id,name,kind', 'payments', 'registeredBy:id,name']);

        return Inertia::render('admin/pawns/show', [
            'pawn' => [
                ...$this->row($pawn),
                ...$pawn->only(['appraised_total', 'principal', 'principal_balance', 'monthly_interest_rate', 'term_months', 'grace_days', 'storage_location', 'notes', 'redeemed_at', 'forfeited_at', 'created_at']),
                'disbursed_at' => $pawn->disbursed_at->toDateString(),
                'interest_paid_until' => $pawn->interest_paid_until->toDateString(),
                'registered_by' => $pawn->registeredBy?->name,
                'customer' => $pawn->customer->only(['code', 'full_name', 'document', 'full_phone', 'photo', 'photo_thumb']),
            ],
            'statement' => $this->pawns->statement($pawn),
            'interests' => $pawn->interests->reverse()->values()->map(fn (PawnInterest $period) => [
                ...$period->only(['period_number', 'principal_balance', 'interest_rate', 'interest_amount']),
                'start_date' => $period->start_date->toDateString(),
                'end_date' => $period->end_date->toDateString(),
                'receipt' => $period->payment?->number,
                'paid_at' => $period->payment?->paid_at,
            ]),
            'items' => $pawn->items->map(fn (PawnItem $item) => [
                ...$item->only(['id', 'description', 'quantity', 'weight_grams', 'karat', 'silver_purity', 'features', 'appraised_value', 'loan_amount', 'monthly_interest_rate', 'photo']),
                'category' => $item->category?->name,
                'status_label' => $item->status->label(),
            ]),
            'payments' => $pawn->payments->map(fn (PawnPayment $p) => [
                ...$p->only(['code', 'number', 'months_paid', 'interest_amount', 'principal_amount', 'amount', 'paid_at', 'notes']),
                'interest_paid_until' => $p->interest_paid_until->toDateString(),
                'type_label' => $p->type->label(),
                'method_label' => $p->paymentSplit()->description(),
            ]),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
        ]);
    }

    /**
     * POST /admin/pawns/{pawn}/payments — Interés (renovación), amortización o rescate.
     */
    public function pay(Request $request, Pawn $pawn): RedirectResponse
    {
        $data = $request->validate([
            'months' => ['required', 'integer', 'min:0', 'max:24'],
            'principal_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            ...PaymentSplit::rules(),
        ], [], ['months' => 'meses de interés', 'principal_amount' => 'capital', ...PaymentSplit::attributes()]);

        $payment = $this->pawns->pay($pawn, (int) $data['months'], Money::cents($data['principal_amount'] ?? 0), $this->cash->requireOpenFor($request->user()), $data['notes'] ?? null, $data);

        return back()->with('success', "{$payment->type->label()} registrado: ".Money::format(Money::cents($payment->amount)).'.')
            ->with('receipt', route('admin.pawns.receipt', [$pawn, $payment]));
    }

    public function forfeit(Pawn $pawn): RedirectResponse
    {
        $this->pawns->forfeit($pawn);

        return back()->with('success', "Empeño {$pawn->number} adjudicado. Sus prendas ya están en el inventario de venta.");
    }

    public function receipt(Pawn $pawn, PawnPayment $payment): Response
    {
        abort_unless($payment->pawn_id === $pawn->id, 404);
        $pawn->load('customer');

        return Inertia::render('admin/receipt', [
            'receipt' => [
                'title' => 'Recibo de empeño',
                'number' => $payment->number,
                'date' => $payment->paid_at,
                'voided' => false,
                'customer' => $pawn->customer->full_name,
                'document' => $pawn->customer->document,
                'lines' => array_values(array_filter([
                    ['label' => 'Empeño', 'value' => $pawn->number],
                    ['label' => 'Concepto', 'value' => $payment->type->label()],
                    $payment->months_paid ? ['label' => 'Interés', 'value' => "{$payment->months_paid} ".($payment->months_paid === 1 ? 'mes' : 'meses').' · Bs '.$payment->interest_amount] : null,
                    (float) $payment->principal_amount > 0 ? ['label' => 'Capital', 'value' => 'Bs '.$payment->principal_amount] : null,
                    ['label' => 'Forma de pago', 'value' => $payment->paymentSplit()->description()],
                    ['label' => 'Capital pendiente', 'value' => 'Bs '.$pawn->principal_balance],
                    $pawn->status === PawnStatus::Active ? ['label' => 'Nueva fecha límite', 'value' => $pawn->due_date->format('d/m/Y')] : ['label' => 'Estado', 'value' => $pawn->status->label()],
                ])),
                'total' => $payment->amount,
                'cashier' => $payment->registeredBy?->name,
            ],
            'company' => Setting::current(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function row(Pawn $pawn): array
    {
        $statement = $this->pawns->statement($pawn);

        return [
            'code' => $pawn->code,
            'number' => $pawn->number,
            'customer' => $pawn->customer?->only(['code', 'full_name', 'document', 'photo', 'photo_thumb']),
            'items_summary' => $pawn->items->map(fn (PawnItem $item) => ($item->quantity > 1 ? "{$item->quantity} × " : '').$item->description)->implode(', '),
            'categories' => $pawn->items->map(fn (PawnItem $item) => $item->category?->kind->value)->unique()->values(),
            'principal' => $pawn->principal,
            'principal_balance' => $pawn->principal_balance,
            'appraised_total' => $pawn->appraised_total,
            'due_date' => $pawn->due_date->toDateString(),
            'status' => $pawn->status->value,
            'status_label' => $pawn->status->label(),
            'status_tone' => $pawn->status->tone(),
            'interest_due' => $statement['interest_due'],
            'months_due' => $statement['months_due'],
            'days_overdue' => $statement['days_overdue'],
            'is_expired' => $statement['is_expired'],
            'days_to_due' => $pawn->status === PawnStatus::Active ? (int) today()->diffInDays(CarbonImmutable::parse($pawn->due_date), false) : null,
        ];
    }
}
