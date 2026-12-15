<?php

namespace App\Http\Controllers\Admin;

use App\Enums\PawnCategoryKind;
use App\Enums\PawnStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdjustPawnInterestRequest;
use App\Http\Requests\Admin\TransferPawnToInventoryRequest;
use App\Models\Customer;
use App\Models\Pawn;
use App\Models\PawnCategory;
use App\Models\PawnInterest;
use App\Models\PawnInterestAdjustment;
use App\Models\PawnItem;
use App\Models\PawnPayment;
use App\Models\Setting;
use App\Services\CashRegisterService;
use App\Services\PawnInterestSchedule;
use App\Services\PawnService;
use App\Support\Money;
use App\Support\PaymentSplit;
use App\Support\SalePrice;
use App\Support\UploadLimits;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as PdfResponse;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * EMPEÑOS: recibir prendas y prestar, cobrar interés, amortizar, rescatar y adjudicar vencidos.
 * Los permisos de registro, edición, eliminación, aprobación y cobro son independientes.
 * Cálculos en App\Services\PawnService.
 */
class PawnController extends Controller
{
    public function __construct(private PawnService $pawns, private CashRegisterService $cash) {}

    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'category', 'per_page']);
        $today = today()->toDateString();

        $pawns = Pawn::with([
            'interests' => fn ($query) => $query->whereNull('pawn_payment_id'),
            'customer', 'items:id,pawn_id,pawn_category_id,description,quantity', 'items.category:id,name,kind',
        ])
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
                ['id' => 'expired', 'name' => 'Para inventario'],
            ],
            'categories' => PawnCategory::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function create(): Response
    {
        return $this->form();
    }

    public function edit(Pawn $pawn): Response
    {
        abort_unless($pawn->status === PawnStatus::Pending, 409, 'El empeño ya fue aprobado.');

        return $this->form($pawn);
    }

    private function form(?Pawn $pawn = null): Response
    {
        return Inertia::render('admin/pawns/create', [
            'today' => today()->toDateString(),
            'draft' => $pawn ? [
                ...$pawn->only(['code', 'term_months', 'storage_location', 'notes', 'draft_version']),
                'disbursed_at' => $pawn->proposed_date?->toDateString(),
                'customer' => [...$pawn->customer->only(['code', 'full_name', 'document', 'photo_thumb', 'full_phone']), 'active_loans' => []],
                'items' => $pawn->items->map(fn (PawnItem $item) => [
                    ...$item->only(['id', 'description', 'features', 'loan_amount']),
                    'pawn_category_id' => (string) $item->pawn_category_id,
                    'quantity' => (string) $item->quantity,
                    'appraised_value' => Money::amount((int) round(Money::cents($item->appraised_value) / $item->quantity)),
                    'weight_grams' => $item->weight_grams ? number_format((float) $item->weight_grams / $item->quantity, 2, '.', '') : '',
                    'karat' => (string) $item->karat,
                    'silver_purity' => (string) $item->silver_purity,
                    'existing_photo' => $item->contract_thumbnail ?? $item->photo,
                ]),
            ] : null,
            'categories' => PawnCategory::where('is_active', true)->orderBy('name')->get()->map(fn (PawnCategory $category) => [
                ...$category->only(['id', 'name', 'monthly_interest_rate', 'loan_to_value', 'grace_days', 'features']),
                'kind' => $category->kind->value,
                'kind_label' => $category->kind->label(),
            ]),
            'goldPrices' => Setting::goldPrices(),
            'silverPrices' => Setting::silverPrices(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        return $this->save($request);
    }

    public function update(Request $request, Pawn $pawn): RedirectResponse
    {
        return $this->save($request, $pawn);
    }

    private function save(Request $request, ?Pawn $pawn = null): RedirectResponse
    {
        $data = $request->validate([
            'customer' => ['required', 'string', Customer::publicCodeRule(Customer::where('is_active', true))],
            'principal' => ['required', 'numeric', 'min:1'],
            'term_months' => ['required', 'integer', 'min:1', 'max:24'],
            'disbursed_at' => ['sometimes', 'bail', 'required', 'date_format:Y-m-d', 'after_or_equal:1000-01-01', 'before_or_equal:'.today()->toDateString()],
            'draft_version' => [Rule::requiredIf($pawn !== null), 'integer', 'min:1'],
            'items.*.id' => ['nullable', 'integer', 'distinct'],
            'items.*.remove_photo' => ['nullable', 'boolean'],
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
            'items.*.photo' => ['nullable', 'image', UploadLimits::rule()],
        ], [
            'disbursed_at.before_or_equal' => 'La fecha del empeño no puede ser futura.',
            ...UploadLimits::messages(['items.*.photo' => 'La foto de la prenda']),
        ], [
            'customer' => 'cliente', 'principal' => 'monto a prestar', 'term_months' => 'plazo', 'disbursed_at' => 'fecha del empeño',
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

        $items = collect($data['items'])->map(fn (array $item, int $index) => [
            ...$item,
            'contract_photo' => $request->file("items.{$index}.photo")?->getRealPath(),
            'photo' => $request->hasFile("items.{$index}.photo") ? fn (): ?string => $this->storeImage($request, "items.{$index}.photo", 'pawns') : null,
        ])->all();

        $pending = $this->pawns->savePending(Customer::wherePublicCode($data['customer'])->firstOrFail(), $items, $data, $pawn);

        return to_route('admin.pawns.show', $pending)->with('success', 'Empeño guardado. Queda pendiente de aprobación.');
    }

    public function approve(Request $request, Pawn $pawn): RedirectResponse
    {
        $request->validate(['draft_version' => ['required', 'integer', 'min:1']]);
        $register = $this->cash->requireOpenFor($request->user());
        if ($request->has('register') && $request->input('register') !== $register->code) {
            return back()->withErrors(['cash_register' => 'La caja abierta cambió. Revisá el desembolso.']);
        }
        $approved = $this->pawns->approve($pawn, $request->integer('draft_version'), $register);

        return to_route('admin.pawns.show', $approved)->with('success', "Empeño {$approved->number} aprobado. Entregá ".Money::format(Money::cents($approved->principal))." de la caja {$register->number}.");
    }

    public function destroy(Request $request, Pawn $pawn): RedirectResponse
    {
        $request->validate(['draft_version' => ['required', 'integer', 'min:1']]);
        $this->pawns->deletePending($pawn, $request->integer('draft_version'));

        return to_route('admin.pawns.index')->with('success', 'Empeño pendiente eliminado.');
    }

    public function show(Request $request, Pawn $pawn, PawnInterestSchedule $schedule): Response
    {
        $pawn = $schedule->refresh($pawn);
        $pawn->load([
            'interests.payment:id,number,paid_at', 'interests.adjustments.registeredBy:id,name',
            'customer', 'items.category:id,name,kind', 'payments', 'registeredBy:id,name', 'approvedBy:id,name',
        ]);

        return Inertia::render('admin/pawns/show', [
            'pawn' => [
                ...$this->row($pawn),
                ...$pawn->only(['appraised_total', 'principal', 'principal_balance', 'monthly_interest_rate', 'term_months', 'grace_days', 'storage_location', 'notes', 'redeemed_at', 'forfeited_at', 'created_at']),
                'proposed_date' => $pawn->proposed_date?->toDateString(),
                'disbursed_at' => $pawn->disbursed_at?->toDateString(),
                'interest_paid_until' => $pawn->interest_paid_until?->toDateString(),
                'registered_by' => $pawn->registeredBy?->name,
                'approved_by' => $pawn->approvedBy?->name,
                'approved_at' => $pawn->approved_at,
                'customer' => $pawn->customer->only(['code', 'full_name', 'document', 'full_phone', 'photo', 'photo_thumb']),
            ],
            'statement' => [
                ...$this->pawns->statement($pawn),
                'payment_month_limit' => $schedule->paymentMonthLimit($pawn->interests),
            ],
            'contract' => $pawn->contract()->first(['reconstructed', 'created_at'])?->only(['reconstructed', 'created_at']),
            'interests' => $pawn->interests->reverse()->values()->map(fn (PawnInterest $period) => [
                ...$period->only(['period_number', 'principal_balance', 'interest_rate', 'interest_amount']),
                'original_amount' => $period->originalAmount(),
                'adjustments' => $period->adjustments->map(fn (PawnInterestAdjustment $adjustment) => [
                    ...$adjustment->only(['previous_amount', 'new_amount', 'reason', 'created_at']),
                    'author' => $adjustment->registeredBy?->name,
                ]),
                'start_date' => $period->start_date->toDateString(),
                'end_date' => $period->end_date->toDateString(),
                'receipt' => $period->payment?->number,
                'paid_at' => $period->payment?->paid_at,
            ]),
            'items' => $pawn->items->map(fn (PawnItem $item) => [
                ...$item->only(['id', 'description', 'quantity', 'weight_grams', 'karat', 'silver_purity', 'features', 'appraised_value', 'loan_amount', 'monthly_interest_rate']),
                'category' => $item->category?->name,
                'suggested_sale_price' => SalePrice::suggested($item->appraised_value),
                'photo' => $item->contract_thumbnail ?? $item->photo,
                'full_photo' => $item->photo,
                'status_label' => $item->status->label(),
            ]),
            'payments' => $pawn->payments->map(fn (PawnPayment $p) => [
                ...$p->only(['code', 'number', 'months_paid', 'interest_amount', 'principal_amount', 'amount', 'paid_at', 'notes']),
                'interest_paid_until' => $p->interest_paid_until->toDateString(),
                'type_label' => $p->type->label(),
                'method_label' => $p->paymentSplit()->description(),
            ]),
            'cashRegister' => ($register = $this->cash->openFor($request->user()))
                ? [...$register->only(['code', 'number']), 'balance' => $pawn->status === PawnStatus::Pending ? Money::amount($register->balanceCents()) : null]
                : null,
        ]);
    }

    public function contract(Request $request, Pawn $pawn): PdfResponse
    {
        $contract = $pawn->contract()->firstOrFail();
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($contract->pdf(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => $disposition.'; filename="Contrato-'.$pawn->number.'.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function adjustInterest(AdjustPawnInterestRequest $request, Pawn $pawn, int $period): RedirectResponse
    {
        $data = $request->validated();
        $this->pawns->adjustInterest($pawn, $period, Money::cents($data['amount']), $data['reason'], (int) $data['expected_version']);

        return back()->with('success', "Interés del mes {$period} actualizado.");
    }

    /**
     * POST /admin/pawns/{pawn}/payments — Interés (renovación), amortización o rescate.
     */
    public function pay(Request $request, Pawn $pawn): RedirectResponse
    {
        $data = $request->validate([
            'months' => ['required', 'integer', 'min:0', 'max:255'],
            'expected_coverage' => ['sometimes', 'date_format:Y-m-d'],
            'expected_interest' => ['sometimes', 'numeric', 'min:0'],
            'expected_balance' => ['sometimes', 'numeric', 'min:0'],
            'principal_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            ...PaymentSplit::rules(),
        ], [], ['months' => 'meses de interés', 'principal_amount' => 'capital', ...PaymentSplit::attributes()]);

        $payment = $this->pawns->pay($pawn, (int) $data['months'], Money::cents($data['principal_amount'] ?? 0), $this->cash->requireOpenFor($request->user()), $data['notes'] ?? null, $data);

        return back()->with('success', "{$payment->type->label()} registrado: ".Money::format(Money::cents($payment->amount)).'.')
            ->with('receipt', route('admin.pawns.receipt', [$pawn, $payment]));
    }

    public function forfeit(TransferPawnToInventoryRequest $request, Pawn $pawn): RedirectResponse
    {
        $this->pawns->forfeit($pawn, $request->validated('sale_prices'));

        return back()->with('success', "Empeño {$pawn->number} cerrado. Encontrá las prendas en Inventario.");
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
            'draft_version' => $pawn->draft_version,
            'customer' => $pawn->customer?->only(['code', 'full_name', 'document', 'photo', 'photo_thumb']),
            'items_summary' => $pawn->items->map(fn (PawnItem $item) => ($item->quantity > 1 ? "{$item->quantity} × " : '').$item->description)->implode(', '),
            'categories' => $pawn->items->map(fn (PawnItem $item) => $item->category?->kind->value)->unique()->values(),
            'principal' => $pawn->principal,
            'principal_balance' => $pawn->principal_balance,
            'appraised_total' => $pawn->appraised_total,
            'due_date' => $pawn->due_date?->toDateString(),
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
