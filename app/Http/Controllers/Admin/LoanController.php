<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LoanStatus;
use App\Enums\PaymentFrequency;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Models\CollectionRoute;
use App\Models\CollectionVisit;
use App\Models\Customer;
use App\Models\Loan;
use App\Models\LoanAttachment;
use App\Models\LoanInstallment;
use App\Models\LoanPayment;
use App\Models\LoanProduct;
use App\Models\Setting;
use App\Services\CashRegisterService;
use App\Services\LoanAttachmentService;
use App\Services\LoanCalculator;
use App\Services\LoanService;
use App\Support\Money;
use App\Support\Weekdays;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * PRÉSTAMOS: lista, solicitud con simulador, ficha con cronograma, aprobación, desembolso y cobro en oficina.
 * Permisos: prestamos.ver · crear · aprobar · desembolsar · cobrar · anular
 * La lógica de dinero está en App\Services\LoanService.
 */
class LoanController extends Controller
{
    public function __construct(private LoanService $loans, private CashRegisterService $cash, private LoanAttachmentService $attachments) {}

    /**
     * GET /admin/loans — Lista con filtros (estado, en mora, ruta, tipo de préstamo).
     */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'route', 'product', 'per_page']);

        $loans = Loan::with(['customer', 'product:id,name', 'route:id,name,color'])
            ->withCount(['installments as overdue_count' => fn (Builder $q) => $q->overdue()])
            ->withMin(['installments as oldest_overdue' => fn (Builder $q) => $q->overdue()], 'due_date')
            ->search($filters['search'] ?? null)
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $status === 'overdue' ? $q->overdue() : $q->where('status', $status))
            ->when($filters['route'] ?? null, fn (Builder $q, string $route) => $q->where('collection_route_id', $route))
            ->when($filters['product'] ?? null, fn (Builder $q, string $product) => $q->where('loan_product_id', $product))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (Loan $loan) => self::row($loan));

        return Inertia::render('admin/loans/index', [
            'loans' => $loans,
            'filters' => $filters,
            'statuses' => [...LoanStatus::options(), ['id' => 'overdue', 'name' => 'En mora']],
            'routes' => CollectionRoute::orderBy('name')->get(['id', 'name']),
            'products' => LoanProduct::orderBy('name')->get(['id', 'name']),
        ]);
    }

    /**
     * GET /admin/loans/create — Solicitud con simulador del cronograma.
     */
    public function create(): Response
    {
        return Inertia::render('admin/loans/create', [
            'products' => LoanProduct::where('is_active', true)->orderBy('name')->get()->map(fn (LoanProduct $product) => [
                ...$product->only(['id', 'name', 'description', 'interest_rate', 'min_amount', 'max_amount', 'default_term_days', 'skip_holidays', 'late_fee_value', 'grace_days']),
                'late_fee_type' => $product->late_fee_type->value,
                'collection_weekdays' => Weekdays::normalize($product->collection_weekdays),
            ]),
            'frequencies' => PaymentFrequency::options(),
            'routes' => CollectionRoute::where('is_active', true)->with('collector:id,name')->orderBy('name')->get(['id', 'name', 'color', 'collector_id']),
        ]);
    }

    /**
     * GET /admin/loans-quote — Simulación (JSON) con las mismas reglas que se usarán al desembolsar.
     */
    public function quote(Request $request, LoanCalculator $calculator): JsonResponse
    {
        $data = $request->validate([
            'product' => ['required', 'exists:loan_products,id'],
            'principal' => ['required', 'numeric', 'min:1', 'max:10000000'],
            'term_days' => ['required', 'integer', 'min:1', 'max:3650'],
            'loan_date' => ['nullable', ...self::loanDateRules()],
            'interest_rate' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'frequency' => ['required', Rule::enum(PaymentFrequency::class)],
            'collection_weekdays' => ['nullable', 'array'],
            'collection_weekdays.*' => ['integer', 'between:1,7'],
        ]);
        $product = LoanProduct::findOrFail($data['product']);
        $interestRate = isset($data['interest_rate']) ? (float) $data['interest_rate'] : (float) $product->interest_rate;
        $frequency = PaymentFrequency::from($data['frequency']);
        $weekdays = Weekdays::normalize($data['collection_weekdays'] ?? $product->collection_weekdays);

        $quote = $calculator->quote(
            Money::cents($data['principal']), $interestRate, $frequency->installmentsFor((int) $data['term_days'], count($weekdays)),
            $frequency, isset($data['loan_date']) ? CarbonImmutable::parse($data['loan_date']) : CarbonImmutable::today(), $weekdays, $product->skip_holidays,
        );

        return response()->json([
            'interest' => Money::amount($quote['interest']),
            'total' => Money::amount($quote['total']),
            'installment' => Money::amount($quote['installment']),
            'schedule' => array_map(fn (array $row) => [...$row, 'amount' => Money::amount($row['amount'])], $quote['schedule']),
        ]);
    }

    /**
     * POST /admin/loans — Registra la solicitud.
     */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'customer' => ['required', 'string', Customer::publicCodeRule()],
            'guarantor' => ['nullable', 'string', 'different:customer', Customer::publicCodeRule()],
            'loan_product_id' => ['required', Rule::exists('loan_products', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'collection_route_id' => ['nullable', Rule::exists('collection_routes', 'id')->whereNull('deleted_at')],
            'previous_loan' => ['nullable', 'string', Loan::publicCodeRule()],
            'principal' => ['required', 'numeric', 'min:1', 'max:10000000'],
            'term_days' => ['required', 'integer', 'min:1', 'max:3650'],
            'loan_date' => ['required', ...self::loanDateRules()],
            'interest_rate' => ['required', 'numeric', 'min:0', 'max:500'],
            'frequency' => ['required', Rule::enum(PaymentFrequency::class)],
            'collection_weekdays' => ['required', 'array', 'min:1'],
            'collection_weekdays.*' => ['integer', 'between:1,7'],
            'notes' => ['nullable', 'string', 'max:1000'],
            ...LoanAttachmentService::rules(),
        ], ['guarantor.different' => 'El garante no puede ser el mismo cliente.', ...LoanAttachmentService::messages()], [
            'attachment' => 'archivo', 'customer' => 'cliente', 'guarantor' => 'garante', 'loan_product_id' => 'tipo de préstamo', 'collection_route_id' => 'ruta',
            'principal' => 'monto', 'term_days' => 'plazo', 'loan_date' => 'fecha del préstamo', 'installments' => 'plazo', 'interest_rate' => 'interés', 'frequency' => 'frecuencia de cobro', 'collection_weekdays' => 'días de cobro',
        ]);

        // El plazo se pide en días: la frecuencia y los días de cobro solo definen cuántas cuotas son
        $product = LoanProduct::findOrFail($data['loan_product_id']);
        $installments = PaymentFrequency::from($data['frequency'])->installmentsFor((int) $data['term_days'], count(Weekdays::normalize($data['collection_weekdays'])));

        // La solicitud y sus adjuntos se registran juntos: si falla un archivo, no queda la solicitud a medias
        $loan = DB::transaction(function () use ($data, $product, $installments): Loan {
            $loan = $this->loans->request(
                Customer::wherePublicCode($data['customer'])->firstOrFail(),
                $product,
                [
                    ...$data,
                    'installments' => $installments,
                    'guarantor_id' => ($data['guarantor'] ?? null) ? Customer::wherePublicCode($data['guarantor'])->value('id') : null,
                    'previous_loan_id' => ($data['previous_loan'] ?? null) ? Loan::wherePublicCode($data['previous_loan'])->value('id') : null,
                ],
            );
            $this->attachments->attach($loan, $data['attachment'] ?? null);

            return $loan;
        });

        return to_route('admin.loans.show', $loan)->with('success', "Solicitud {$loan->number} registrada.");
    }

    /**
     * Fecha del préstamo: puede ser pasada (para cargar préstamos anteriores) o futura, hasta un año.
     *
     * @return list<string>
     */
    private static function loanDateRules(): array
    {
        return ['date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:'.today()->addYear()->toDateString()];
    }

    /**
     * GET /admin/loans/{loan} — Ficha: resumen, cronograma, cobros, visitas y ubicación del cliente.
     */
    public function show(Request $request, Loan $loan): Response
    {
        $this->loans->refreshLateFees($loan, CarbonImmutable::today());
        $loan->load([
            'customer.addresses', 'guarantor', 'product:id,name', 'route.collector:id,name', 'previousLoan:id,number',
            'installments', 'payments.collector:id,name', 'visits.collector:id,name', 'attachments.registeredBy:id,name', 'registeredBy:id,name',
            'approvedBy:id,name', 'disbursedBy:id,name',
        ]);

        return Inertia::render('admin/loans/show', [
            'loan' => [
                ...self::row($loan),
                ...$loan->only(['interest_rate', 'interest_amount', 'installment_amount', 'late_fee_paid', 'grace_days', 'late_fee_value', 'notes', 'rejection_reason', 'cancel_reason', 'approved_at', 'disbursed_at', 'paid_at', 'cancelled_at', 'first_due_date', 'last_due_date', 'created_at']),
                'loan_date' => $loan->loan_date?->toDateString(),
                'collection_days_label' => Weekdays::label($loan->collection_weekdays),
                'late_fee_type' => $loan->late_fee_type->value,
                'guarantor' => $loan->guarantor?->only(['code', 'full_name', 'document']),
                'previous_loan' => $loan->previousLoan?->only(['code', 'number']),
                'collector' => $loan->route?->collector?->name,
                'registered_by' => $loan->registeredBy?->name,
                'approved_by' => $loan->approvedBy?->name,
                'disbursed_by' => $loan->disbursedBy?->name,
                'customer' => [...$loan->customer->only(['code', 'full_name', 'document', 'full_phone', 'photo', 'photo_thumb', 'address']), 'phone' => $loan->customer->phone, 'phone_country_code' => $loan->customer->phone_country_code],
            ],
            'summary' => $this->loans->summary($loan),
            'installments' => $loan->installments->map(fn (LoanInstallment $i) => [
                'number' => $i->number,
                'due_date' => $i->due_date->toDateString(),
                'amount' => $i->amount,
                'paid_amount' => $i->paid_amount,
                'late_fee' => $i->late_fee,
                'late_fee_paid' => $i->late_fee_paid,
                'paid_at' => $i->paid_at,
            ]),
            'payments' => $loan->payments->map(fn (LoanPayment $p) => self::paymentRow($p)),
            'visits' => $loan->visits->map(fn (CollectionVisit $v) => [
                'result' => $v->result->value,
                'result_label' => $v->result->label(),
                'result_tone' => $v->result->tone(),
                'promise_date' => $v->promise_date?->toDateString(),
                'promise_amount' => $v->promise_amount,
                'notes' => $v->notes,
                'photo' => $v->photo,
                'distance_meters' => $v->distance_meters,
                'visited_at' => $v->visited_at,
                'collector' => $v->collector?->name,
            ]),
            'attachments' => $loan->attachments->map(fn (LoanAttachment $a) => [
                ...$a->only(['code', 'original_name', 'mime_type', 'size', 'created_at']),
                'is_image' => $a->isImage(),
                'registered_by' => $a->registeredBy?->name,
            ]),
            'mapPoints' => $loan->customer->mapPoints(),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
            'paymentMethods' => PaymentMethod::collectable(),
            'geofence' => (int) Setting::get('geofence_meters'),
            'googleMapsKey' => config('services.google_maps.key'),
        ]);
    }

    public function approve(Request $request, Loan $loan): RedirectResponse
    {
        $this->loans->approve($loan, $request->user());

        return back()->with('success', "Préstamo {$loan->number} aprobado. Ya se puede desembolsar.");
    }

    public function reject(Request $request, Loan $loan): RedirectResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']], [], ['reason' => 'motivo']);
        $this->loans->reject($loan, $data['reason'], $request->user());

        return back()->with('success', "Préstamo {$loan->number} rechazado.");
    }

    public function cancel(Request $request, Loan $loan): RedirectResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']], [], ['reason' => 'motivo']);
        $this->loans->cancel($loan, $data['reason']);

        return back()->with('success', "Préstamo {$loan->number} anulado.");
    }

    public function disburse(Request $request, Loan $loan): RedirectResponse
    {
        $this->loans->disburse($loan, $this->cash->requireOpenFor($request->user()), $request->user());

        return back()->with('success', "Préstamo {$loan->number} desembolsado. El cronograma ya está generado.");
    }

    /**
     * POST /admin/loans/{loan}/payments — Cobro en oficina.
     */
    public function pay(Request $request, Loan $loan): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', Rule::in(array_column(PaymentMethod::collectable(), 'id'))],
            'notes' => ['nullable', 'string', 'max:500'],
        ], [], ['amount' => 'monto', 'method' => 'forma de pago']);

        $method = PaymentMethod::from($data['method']);
        $register = $method->isCash() ? $this->cash->requireOpenFor($request->user()) : $this->cash->openFor($request->user());
        $payment = $this->loans->pay($loan, Money::cents($data['amount']), $method, $request->user(), $register, LoanPayment::CHANNEL_OFFICE, notes: $data['notes'] ?? null);

        return back()->with('success', "Cobro {$payment->number} registrado por ".Money::format(Money::cents($payment->amount)).'.')
            ->with('receipt', route('admin.loans.receipt', [$loan, $payment]));
    }

    public function voidPayment(Request $request, Loan $loan, LoanPayment $payment): RedirectResponse
    {
        abort_unless($payment->loan_id === $loan->id, 404);
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']], [], ['reason' => 'motivo']);
        $this->loans->void($payment, $data['reason'], $request->user(), $this->cash->openFor($request->user()));

        return back()->with('success', "Cobro {$payment->number} anulado.");
    }

    /**
     * GET /admin/loans/{loan}/payments/{payment}/receipt — Recibo para imprimir (impresora térmica de 80 mm o A4).
     */
    public function receipt(Loan $loan, LoanPayment $payment): Response
    {
        abort_unless($payment->loan_id === $loan->id, 404);
        $loan->load(['customer', 'installments']);
        $payment->load(['collector:id,name', 'allocations.installment:id,number']);

        return Inertia::render('admin/receipt', [
            'receipt' => [
                'title' => 'Recibo de cobro',
                'number' => $payment->number,
                'date' => $payment->paid_at,
                'voided' => $payment->isVoided(),
                'customer' => $loan->customer->full_name,
                'document' => $loan->customer->document,
                'lines' => [
                    ['label' => 'Préstamo', 'value' => $loan->number],
                    ['label' => 'Cuotas', 'value' => $payment->allocations->map(fn ($a) => $a->installment->number)->unique()->implode(', ')],
                    ['label' => 'A cuotas', 'value' => 'Bs '.number_format((float) $payment->applied_installments, 2)],
                    ['label' => 'A mora', 'value' => 'Bs '.number_format((float) $payment->applied_late_fees, 2)],
                    ['label' => 'Forma de pago', 'value' => $payment->method->label()],
                    ['label' => 'Saldo pendiente', 'value' => 'Bs '.Money::amount($loan->balanceCents())],
                ],
                'total' => $payment->amount,
                'cashier' => $payment->collector?->name,
            ],
            'company' => Setting::current(),
        ]);
    }

    /**
     * Fila de la lista de préstamos (también la base de la ficha).
     *
     * @return array<string, mixed>
     */
    public static function row(Loan $loan): array
    {
        $balance = $loan->balanceCents();
        $total = Money::cents($loan->total_amount);

        return [
            'code' => $loan->code,
            'number' => $loan->number,
            'customer' => $loan->customer?->only(['code', 'full_name', 'document', 'photo', 'photo_thumb']),
            'product' => $loan->product?->name,
            'route' => $loan->route?->only(['id', 'name', 'color']),
            'frequency' => $loan->frequency->value,
            'frequency_label' => $loan->frequency->label(),
            'installments_count' => $loan->installments_count,
            'installments_label' => "{$loan->installments_count} {$loan->frequency->unit($loan->installments_count)}",
            'principal' => $loan->principal,
            'total_amount' => $loan->total_amount,
            'paid_amount' => $loan->paid_amount,
            'balance' => Money::amount($balance),
            'progress' => $total > 0 ? (int) floor(Money::cents($loan->paid_amount) * 100 / $total) : 0,
            'status' => $loan->status->value,
            'status_label' => $loan->status->label(),
            'status_tone' => $loan->status->tone(),
            'overdue_count' => $loan->overdue_count ?? null,
            'days_late' => isset($loan->oldest_overdue) ? (int) CarbonImmutable::parse($loan->oldest_overdue)->diffInDays(today()) : 0,
            'disbursed_at' => $loan->disbursed_at,
            'created_at' => $loan->created_at,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function paymentRow(LoanPayment $payment): array
    {
        return [
            'code' => $payment->code,
            'number' => $payment->number,
            'amount' => $payment->amount,
            'applied_installments' => $payment->applied_installments,
            'applied_late_fees' => $payment->applied_late_fees,
            'method' => $payment->method->value,
            'method_label' => $payment->method->label(),
            'channel' => $payment->channel,
            'paid_at' => $payment->paid_at,
            'collector' => $payment->collector?->name,
            'distance_meters' => $payment->distance_meters,
            'latitude' => $payment->latitude,
            'longitude' => $payment->longitude,
            'settled' => $payment->collector_settlement_id !== null || $payment->cash_register_id !== null,
            'voided_at' => $payment->voided_at,
            'void_reason' => $payment->void_reason,
            'notes' => $payment->notes,
        ];
    }
}
