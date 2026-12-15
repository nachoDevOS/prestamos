<?php

namespace App\Http\Controllers\Field;

use App\Enums\PaymentMethod;
use App\Enums\VisitResult;
use App\Http\Controllers\Admin\LoanController;
use App\Http\Controllers\Controller;
use App\Models\CollectionRoute;
use App\Models\CollectorLocation;
use App\Models\Loan;
use App\Models\LoanInstallment;
use App\Models\LoanPayment;
use App\Models\Setting;
use App\Models\User;
use App\Services\LoanService;
use App\Services\SettlementService;
use App\Support\Geo;
use App\Support\Money;
use App\Support\UploadLimits;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * APP DEL COBRADOR (pantalla para celular): su ruta del día, mapa, cobro con GPS, visitas y rastreo.
 * Ve solo los préstamos de las rutas que tiene asignadas. Permisos: cobranza.ver · cobranza.cobrar
 */
class CollectorController extends Controller
{
    public function __construct(private LoanService $loans, private SettlementService $settlements) {}

    /**
     * GET /cobrador — Clientes de mi ruta con lo que toca cobrar hoy. El navegador los ordena por cercanía.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $today = today()->toDateString();

        $loans = $this->myLoans($user)
            ->with(['customer.addresses', 'route:id,name,color', 'installments' => fn ($q) => $q->unpaid(), 'visits' => fn ($q) => $q->whereDate('visited_at', $today)])
            ->get()
            ->map(function (Loan $loan) use ($today) {
                $overdue = $loan->installments->filter(fn (LoanInstallment $i) => $i->due_date->toDateString() < $today);
                $dueNow = $loan->installments->filter(fn (LoanInstallment $i) => $i->due_date->toDateString() <= $today);
                $lastVisit = $loan->visits->first();

                return [
                    'code' => $loan->code,
                    'number' => $loan->number,
                    'customer' => $loan->customer->only(['full_name', 'full_phone', 'photo_thumb', 'address']),
                    'route' => $loan->route?->only(['name', 'color']),
                    'installment_amount' => $loan->installment_amount,
                    'due_today' => Money::amount($dueNow->sum(fn (LoanInstallment $i) => $i->pendingCents()) + $loan->installments->sum(fn (LoanInstallment $i) => $i->pendingLateFeeCents())),
                    'overdue_count' => $overdue->count(),
                    'days_late' => $overdue->isEmpty() ? 0 : (int) $overdue->first()->due_date->diffInDays(today()),
                    'balance' => Money::amount($loan->balanceCents()),
                    'points' => $loan->customer->mapPoints(),
                    'visited_today' => $lastVisit?->result->label(),
                    'visited_tone' => $lastVisit?->result->tone(),
                ];
            })
            ->sortByDesc('days_late')->values();

        $collectedToday = LoanPayment::valid()->where('collector_id', $user->id)->whereDate('paid_at', $today)->get();
        $pending = $this->settlements->pendingFor($user);

        return Inertia::render('field/index', [
            'loans' => $loans,
            'stats' => [
                'clients' => $loans->count(),
                'to_collect' => Money::amount($loans->sum(fn (array $l) => Money::cents($l['due_today']))),
                'collected' => Money::amount($collectedToday->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
                'payments' => $collectedToday->count(),
                'visited' => $loans->whereNotNull('visited_today')->count(),
                'in_hand' => Money::amount($pending['expected_cash']),
            ],
            'routes' => CollectionRoute::where('collector_id', $user->id)->get(['name', 'color']),
            'trackingSeconds' => (int) config('lending.tracking_interval_seconds'),
            'googleMapsKey' => config('services.google_maps.key'),
        ]);
    }

    /**
     * GET /cobrador/loans/{loan} — Ficha corta del préstamo para cobrar en la puerta del cliente.
     */
    public function show(Request $request, Loan $loan): Response
    {
        $this->authorizeLoan($request->user(), $loan);
        $this->loans->refreshLateFees($loan, CarbonImmutable::today());
        $loan->load(['customer.addresses', 'route:id,name,color', 'installments', 'payments' => fn ($q) => $q->with('collector:id,name')->limit(10), 'visits' => fn ($q) => $q->with('collector:id,name')->limit(10)]);

        return Inertia::render('field/loan', [
            'loan' => [
                ...LoanController::row($loan),
                'installment_amount' => $loan->installment_amount,
                'customer' => [...$loan->customer->only(['full_name', 'document', 'full_phone', 'photo', 'photo_thumb', 'address']), 'phone' => $loan->customer->phone, 'phone_country_code' => $loan->customer->phone_country_code],
            ],
            'summary' => $this->loans->summary($loan),
            'installments' => $loan->installments->map(fn (LoanInstallment $i) => [
                'number' => $i->number,
                'due_date' => $i->due_date->toDateString(),
                'amount' => $i->amount,
                'paid_amount' => $i->paid_amount,
                'late_fee' => $i->late_fee,
                'late_fee_paid' => $i->late_fee_paid,
            ]),
            'payments' => $loan->payments->map(fn (LoanPayment $p) => LoanController::paymentRow($p)),
            // Los cobros ya se listan arriba: aquí solo las visitas sin pago
            'visits' => $loan->visits->reject(fn ($v) => $v->result === VisitResult::Paid)->values()->map(fn ($v) => [
                'result_label' => $v->result->label(),
                'result_tone' => $v->result->tone(),
                'promise_date' => $v->promise_date?->toDateString(),
                'notes' => $v->notes,
                'visited_at' => $v->visited_at,
                'collector' => $v->collector?->name,
            ]),
            'points' => $loan->customer->mapPoints(),
            'paymentMethods' => PaymentMethod::collectable(),
            'visitResults' => VisitResult::manual(),
            'geofence' => (int) Setting::get('geofence_meters'),
            'googleMapsKey' => config('services.google_maps.key'),
        ]);
    }

    /** POST /cobrador/loans/{loan}/pay — Cobro en la calle con la ubicación del celular. */
    public function pay(Request $request, Loan $loan): RedirectResponse
    {
        $this->authorizeLoan($request->user(), $loan);
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', Rule::in(array_column(PaymentMethod::collectable(), 'id'))],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ], [], ['amount' => 'monto', 'method' => 'forma de pago']);

        $payment = $this->loans->pay(
            $loan, Money::cents($data['amount']), PaymentMethod::from($data['method']), $request->user(), null,
            LoanPayment::CHANNEL_FIELD, $data, $data['notes'] ?? null,
        );

        $far = $payment->distance_meters !== null && $payment->distance_meters > (int) Setting::get('geofence_meters');

        return back()->with('success', "Cobro {$payment->number} de ".Money::format(Money::cents($payment->amount)).' registrado.'.($far ? " Quedó marcado: estás a {$payment->distance_meters} m del cliente." : ''))
            ->with('receipt', route('field.receipt', [$loan, $payment]));
    }

    /** POST /cobrador/loans/{loan}/visit — Visita sin cobro: no estaba, promesa de pago, se negó… */
    public function visit(Request $request, Loan $loan): RedirectResponse
    {
        $this->authorizeLoan($request->user(), $loan);
        $data = $request->validate([
            'result' => ['required', Rule::in(array_column(VisitResult::manual(), 'id'))],
            'promise_date' => ['nullable', 'required_if:result,promise', 'date', 'after_or_equal:today'],
            'promise_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
            'photo' => ['nullable', 'image', UploadLimits::rule()],
        ], UploadLimits::messages(['photo' => 'La foto']), ['result' => 'resultado', 'promise_date' => 'fecha de la promesa', 'photo' => 'foto']);

        $distance = isset($data['latitude'], $data['longitude'])
            ? Geo::nearest((float) $data['latitude'], (float) $data['longitude'], $loan->customer->mapPoints())
            : null;

        $loan->visits()->create([
            ...collect($data)->except('photo')->all(),
            'collector_id' => $request->user()->id,
            'photo' => $this->storeImage($request, 'photo', 'visits'),
            'distance_meters' => $distance,
            'visited_at' => now(),
        ]);

        return back()->with('success', 'Visita registrada.');
    }

    /** POST /cobrador/location — Posición del celular (la envía la app cada minuto mientras está abierta). */
    public function location(Request $request): HttpResponse
    {
        $data = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
            'battery' => ['nullable', 'integer', 'between:0,100'],
        ]);

        CollectorLocation::create([...$data, 'user_id' => $request->user()->id, 'recorded_at' => now()]);

        return response()->noContent();
    }

    /** GET /cobrador/loans/{loan}/payments/{payment}/receipt — Recibo para mostrar o compartir por WhatsApp. */
    public function receipt(Request $request, Loan $loan, LoanPayment $payment): Response
    {
        $this->authorizeLoan($request->user(), $loan);

        return app(LoanController::class)->receipt($loan, $payment);
    }

    /**
     * Préstamos vigentes de las rutas del cobrador.
     *
     * @return Builder<Loan>
     */
    private function myLoans(User $user): Builder
    {
        return Loan::active()->whereIn('collection_route_id', CollectionRoute::where('collector_id', $user->id)->select('id'));
    }

    private function authorizeLoan(User $user, Loan $loan): void
    {
        abort_unless($user->isSuperAdmin() || $loan->route?->collector_id === $user->id, 403, 'Este préstamo no es de tu ruta.');
    }
}
