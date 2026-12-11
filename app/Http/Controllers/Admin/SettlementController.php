<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CollectorSettlement;
use App\Models\LoanPayment;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\SettlementService;
use App\Support\Money;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * RENDICIONES: el cobrador entrega en caja lo que cobró en la calle.
 * Permisos: rendiciones.ver · rendiciones.crear
 */
class SettlementController extends Controller
{
    public function __construct(private SettlementService $settlements, private CashRegisterService $cash) {}

    public function index(Request $request): Response
    {
        // Cobradores con cobros pendientes de rendir
        $pending = LoanPayment::pendingSettlement()->with(['collector:id,name', 'loan.customer'])->orderBy('paid_at')->get()
            ->groupBy('collector_id')
            ->map(function ($payments) {
                $cash = $payments->filter(fn (LoanPayment $p) => $p->method->isCash());

                return [
                    'collector_id' => $payments->first()->collector_id,
                    'collector' => $payments->first()->collector?->name,
                    'payments_count' => $payments->count(),
                    'expected_cash' => Money::amount($cash->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
                    'non_cash' => Money::amount($payments->diff($cash)->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
                    'first_at' => $payments->first()->paid_at,
                    'payments' => $payments->map(fn (LoanPayment $p) => [
                        'number' => $p->number,
                        'loan' => $p->loan->number,
                        'loan_code' => $p->loan->code,
                        'customer' => $p->loan->customer->full_name,
                        'amount' => $p->amount,
                        'method_label' => $p->method->label(),
                        'paid_at' => $p->paid_at,
                        'distance_meters' => $p->distance_meters,
                    ])->values(),
                ];
            })->values();

        $history = CollectorSettlement::with(['collector:id,name', 'cashRegister:id,number', 'registeredBy:id,name'])
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (CollectorSettlement $s) => [
                ...$s->only(['code', 'number', 'payments_count', 'expected_cash', 'non_cash_amount', 'delivered_cash', 'difference', 'settled_at', 'notes']),
                'collector' => $s->collector?->name,
                'cash_register' => $s->cashRegister?->number,
                'received_by' => $s->registeredBy?->name,
            ]);

        return Inertia::render('admin/settlements/index', [
            'pending' => $pending,
            'history' => $history,
            'filters' => $request->only(['per_page']),
            'cashRegister' => $this->cash->openFor($request->user())?->only(['code', 'number']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'collector_id' => ['required', 'exists:users,id'],
            'delivered_cash' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ], [], ['delivered_cash' => 'efectivo entregado']);

        $settlement = $this->settlements->settle(
            User::findOrFail($data['collector_id']),
            $this->cash->requireOpenFor($request->user()),
            Money::cents($data['delivered_cash']),
            $data['notes'] ?? null,
        );
        $difference = Money::cents($settlement->difference);

        return back()->with($difference === 0 ? 'success' : 'error', "Rendición {$settlement->number} registrada".($difference === 0
            ? '. Cuadra exacto.'
            : ' con '.($difference > 0 ? 'sobrante' : 'faltante').' de '.Money::format(abs($difference)).'.'));
    }
}
