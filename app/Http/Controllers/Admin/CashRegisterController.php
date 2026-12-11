<?php

namespace App\Http\Controllers\Admin;

use App\Enums\CashMovementType;
use App\Enums\CashRegisterStatus;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Models\CashMovement;
use App\Models\CashRegister;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CAJAS: apertura con conteo de billetes, ingresos / retiros / gastos, movimientos y cierre con arqueo.
 * Cada usuario ve SU caja; con cajas.ver ve todas. Abrir: cajas.crear · Movimientos: cajas.editar · Cerrar: cajas.cerrar
 */
class CashRegisterController extends Controller
{
    /** Con cualquiera de estos permisos se entra a Cajas. */
    private const PERMISSIONS = ['cajas.ver', 'cajas.crear', 'cajas.editar', 'cajas.cerrar'];

    public function __construct(private CashRegisterService $cash) {}

    public function index(Request $request): Response
    {
        abort_unless($request->user()->canAny(self::PERMISSIONS), 403);
        $seeAll = $request->user()->can('cajas.ver');
        $filters = $request->only(['status', 'user', 'per_page']);

        $registers = CashRegister::with('user:id,name')
            ->when(! $seeAll, fn (Builder $q) => $q->where('user_id', $request->user()->id))
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters['user'] ?? null, fn (Builder $q, string $user) => $q->where('user_id', $user))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (CashRegister $register) => $this->row($register));

        return Inertia::render('admin/cash/index', [
            'registers' => $registers,
            'filters' => $filters,
            'mine' => $this->cash->openFor($request->user())?->only(['code', 'number']),
            'statuses' => CashRegisterStatus::options(),
            'users' => $seeAll ? User::where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'denominations' => config('lending.denominations'),
        ]);
    }

    /** GET /admin/cash/mine — Atajo del menú "Mi caja": la caja abierta del usuario o la lista. */
    public function mine(Request $request): RedirectResponse
    {
        abort_unless($request->user()->canAny(self::PERMISSIONS), 403);
        $register = $this->cash->openFor($request->user());

        return $register ? to_route('admin.cash.show', $register) : to_route('admin.cash.index');
    }

    /** POST /admin/cash — Abre una caja para un cajero con el efectivo contado. */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'user_id' => ['required', Rule::exists('users', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'breakdown' => ['array'],
            'breakdown.*' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:500'],
        ], [], ['user_id' => 'cajero']);

        $breakdown = $this->cleanBreakdown($data['breakdown'] ?? []);
        $register = $this->cash->open(User::findOrFail($data['user_id']), CashRegisterService::breakdownCents($breakdown), $breakdown, $data['notes'] ?? null);

        return to_route('admin.cash.show', $register)->with('success', "Caja {$register->number} abierta con ".Money::format(Money::cents($register->opening_amount)).'.');
    }

    public function show(Request $request, CashRegister $cashRegister): Response
    {
        $this->authorizeView($request, $cashRegister);
        $cashRegister->load(['user:id,name', 'closedBy:id,name']);

        $movements = $cashRegister->movements()->with('registeredBy:id,name')->latest('id')->get();
        // Resumen por tipo: solo efectivo (lo que hay en el cajón). Lo cobrado por QR va en qr_total
        $totals = $movements->filter(fn (CashMovement $m) => $m->method === PaymentMethod::Cash)->groupBy(fn (CashMovement $m) => $m->type->value)
            ->map(fn ($group, $type) => [
                'type' => $type,
                'label' => CashMovementType::from($type)->label(),
                'direction' => CashMovementType::from($type)->direction(),
                'count' => $group->count(),
                'total' => Money::amount($group->sum(fn (CashMovement $m) => Money::cents($m->amount))),
            ])->values();

        return Inertia::render('admin/cash/show', [
            'register' => [
                ...$this->row($cashRegister),
                ...$cashRegister->only(['opening_breakdown', 'closing_breakdown', 'expected_amount', 'counted_amount', 'difference', 'notes', 'closed_at']),
                'closed_by' => $cashRegister->closedBy?->name,
                // Cobrado por QR: no está en el cajón, no entra al arqueo
                'qr_total' => Money::amount($cashRegister->qrCents()),
                'is_mine' => $cashRegister->user_id === $request->user()->id,
            ],
            'movements' => $movements->map(fn (CashMovement $m) => [
                'id' => $m->id,
                'type' => $m->type->value,
                'type_label' => $m->type->label(),
                'direction' => $m->direction,
                'amount' => $m->amount,
                'method' => $m->method->value,
                'method_label' => $m->method->label(),
                'concept' => $m->concept,
                'category' => $m->category,
                'occurred_at' => $m->occurred_at,
                'user' => $m->registeredBy?->name,
            ]),
            'totals' => $totals,
            'manualTypes' => array_map(fn (CashMovementType $t) => ['id' => $t->value, 'name' => $t->label()], CashMovementType::manual()),
            'expenseCategories' => ['Combustible', 'Alquiler', 'Servicios básicos', 'Material de escritorio', 'Mantenimiento de motos', 'Refrigerio', 'Otros'],
            'denominations' => config('lending.denominations'),
        ]);
    }

    /** POST /admin/cash/{cashRegister}/movements — Ingreso, retiro o gasto manual. */
    public function movement(Request $request, CashRegister $cashRegister): RedirectResponse
    {
        $this->authorizeOperate($request, $cashRegister);
        $data = $request->validate([
            'type' => ['required', Rule::in(array_map(fn (CashMovementType $t) => $t->value, CashMovementType::manual()))],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'concept' => ['required', 'string', 'max:255'],
            'category' => ['nullable', 'required_if:type,expense', 'string', 'max:60'],
        ], [], ['amount' => 'monto', 'concept' => 'concepto', 'category' => 'categoría']);

        $type = CashMovementType::from($data['type']);
        $this->cash->record($cashRegister, $type, Money::cents($data['amount']), $data['concept'], category: $type === CashMovementType::Expense ? $data['category'] : null);

        return back()->with('success', "{$type->label()} registrado.");
    }

    /** POST /admin/cash/{cashRegister}/close — Cierre con arqueo. */
    public function close(Request $request, CashRegister $cashRegister): RedirectResponse
    {
        abort_unless($request->user()->can('cajas.cerrar') && ($cashRegister->user_id === $request->user()->id || $request->user()->can('cajas.ver')), 403);
        $data = $request->validate([
            'breakdown' => ['array'],
            'breakdown.*' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $breakdown = $this->cleanBreakdown($data['breakdown'] ?? []);
        $register = $this->cash->close($cashRegister, CashRegisterService::breakdownCents($breakdown), $breakdown, $data['notes'] ?? null, $request->user());
        $difference = Money::cents($register->difference);

        return back()->with($difference === 0 ? 'success' : 'error', $difference === 0
            ? "Caja {$register->number} cerrada. El arqueo cuadra."
            : "Caja {$register->number} cerrada con ".($difference > 0 ? 'sobrante' : 'faltante').' de '.Money::format(abs($difference)).'.');
    }

    /**
     * @return array<string, mixed>
     */
    private function row(CashRegister $register): array
    {
        $balance = $register->isOpen() ? $register->balanceCents() : Money::cents($register->expected_amount);

        return [
            'code' => $register->code,
            'number' => $register->number,
            'user' => $register->user?->name,
            'status' => $register->status->value,
            'status_label' => $register->status->label(),
            'opening_amount' => $register->opening_amount,
            'balance' => Money::amount($balance),
            'difference' => $register->difference,
            'opened_at' => $register->opened_at,
            'closed_at' => $register->closed_at,
        ];
    }

    /**
     * Solo las cantidades mayores a cero, con la denominación tal como está en config/lending.php.
     *
     * @param  array<string, int|null>  $breakdown
     * @return array<string, int>
     */
    private function cleanBreakdown(array $breakdown): array
    {
        return collect($breakdown)
            ->only(config('lending.denominations'))
            ->map(fn ($quantity) => (int) $quantity)
            ->filter(fn (int $quantity) => $quantity > 0)
            ->all();
    }

    private function authorizeView(Request $request, CashRegister $register): void
    {
        abort_unless($register->user_id === $request->user()->id || Gate::allows('cajas.ver'), 403);
    }

    private function authorizeOperate(Request $request, CashRegister $register): void
    {
        abort_unless($request->user()->can('cajas.editar') && ($register->user_id === $request->user()->id || $request->user()->can('cajas.ver')), 403);
    }
}
