<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AddressType;
use App\Enums\LoanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CustomerRequest;
use App\Models\Customer;
use App\Models\CustomerAddress;
use App\Models\Loan;
use App\Models\LoanInstallment;
use App\Models\Pawn;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CLIENTES: registro con datos personales, CI (extensión y expedido), contacto y foto.
 * Permisos: clientes.ver · clientes.crear · clientes.editar · clientes.eliminar
 */
class CustomerController extends Controller
{
    /**
     * GET /admin/customers — Lista con buscador, filtro por estado y paginación.
     */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'per_page']);

        $customers = Customer::with('registeredBy:id,name')
            ->search($filters['search'] ?? null)
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('is_active', $status === 'active'))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/customers/index', [
            'customers' => $customers,
            'filters' => $filters,
            'issuedIn' => Customer::ISSUED_IN,
            'genders' => Customer::GENDERS,
            // Key de Google Maps (GOOGLE_MAPS_API_KEY). Es para el navegador: se protege restringiéndola por dominio en Google Cloud
            'googleMapsKey' => config('services.google_maps.key'),
            'phoneCountries' => collect(Customer::PHONE_COUNTRIES)->map(fn (array $country, string $dial) => [...$country, 'dial' => $dial])->values(),
        ]);
    }

    /**
     * GET /admin/customers/{customer} — Ficha del cliente: datos, lugares en el mapa, préstamos, empeños y puntualidad.
     */
    public function show(Customer $customer): Response
    {
        $customer->load(['registeredBy:id,name', 'addresses', 'loans.product:id,name', 'loans.route:id,name,color', 'pawns.items:id,pawn_id,description']);

        // Puntualidad: de las cuotas ya pagadas, cuántas se pagaron hasta su fecha de vencimiento
        $paid = LoanInstallment::whereIn('loan_id', $customer->loans->pluck('id'))->whereNotNull('paid_at')->get(['due_date', 'paid_at']);
        $onTime = $paid->filter(fn (LoanInstallment $i) => $i->paid_at->toDateString() <= $i->due_date->toDateString())->count();

        return Inertia::render('admin/customers/show', [
            'customer' => $customer,
            'addresses' => $customer->addresses->map(fn (CustomerAddress $address) => [
                'id' => $address->id,
                'type' => $address->type->value,
                'type_label' => $address->type->label(),
                ...$address->only(['address', 'reference', 'visit_hours', 'latitude', 'longitude', 'photo']),
            ]),
            'mapPoints' => $customer->mapPoints(),
            'loans' => $customer->loans->map(fn (Loan $loan) => [
                'code' => $loan->code,
                'number' => $loan->number,
                'product' => $loan->product?->name,
                'route' => $loan->route?->only(['name', 'color']),
                'principal' => $loan->principal,
                'total_amount' => $loan->total_amount,
                'paid_amount' => $loan->paid_amount,
                'status' => $loan->status->value,
                'status_label' => $loan->status->label(),
                'status_tone' => $loan->status->tone(),
                'created_at' => $loan->created_at,
            ]),
            'pawns' => $customer->pawns->map(fn (Pawn $pawn) => [
                'code' => $pawn->code,
                'number' => $pawn->number ?? $pawn->code,
                'items' => $pawn->items->pluck('description')->implode(', '),
                'principal' => $pawn->principal,
                'principal_balance' => $pawn->principal_balance,
                'due_date' => $pawn->due_date?->toDateString(),
                'status_label' => $pawn->status->label(),
                'status_tone' => $pawn->status->tone(),
            ]),
            'stats' => [
                'loans' => $customer->loans->count(),
                'active_loans' => $customer->loans->where('status', LoanStatus::Active)->count(),
                'borrowed' => Money::amount($customer->loans->whereIn('status', [LoanStatus::Active, LoanStatus::Paid])->sum(fn (Loan $l) => Money::cents($l->principal))),
                'punctuality' => $paid->count() > 0 ? (int) round($onTime * 100 / $paid->count()) : null,
                'paid_installments' => $paid->count(),
            ],
            'addressTypes' => array_values(array_filter(AddressType::options(), fn (array $o) => $o['id'] !== AddressType::Home->value)),
            'googleMapsKey' => config('services.google_maps.key'),
        ]);
    }

    /**
     * GET /admin/customers-search?q=… — Buscador para los formularios de préstamo y empeño (JSON).
     * Devuelve también los préstamos vigentes del cliente, para ofrecer la renovación.
     */
    public function search(Request $request): JsonResponse
    {
        $customers = Customer::where('is_active', true)
            ->search($request->string('q')->toString())
            ->with(['loans' => fn ($q) => $q->where('status', LoanStatus::Active)])
            ->orderBy('first_last_name')
            ->limit(10)
            ->get();

        return response()->json($customers->map(fn (Customer $customer) => [
            'code' => $customer->code,
            'full_name' => $customer->full_name,
            'document' => $customer->document,
            'photo_thumb' => $customer->photo_thumb,
            'full_phone' => $customer->full_phone,
            'active_loans' => $customer->loans->map(fn (Loan $loan) => [
                'code' => $loan->code,
                'number' => $loan->number,
                'balance' => Money::amount($loan->balanceCents()),
            ]),
        ]));
    }

    /**
     * POST /admin/customers — Registra un cliente.
     */
    public function store(CustomerRequest $request): RedirectResponse
    {
        $customer = Customer::create($this->customerData($request));

        return back()->with('success', "Cliente {$customer->full_name} registrado.");
    }

    /**
     * PUT /admin/customers/{customer} — Actualiza un cliente.
     */
    public function update(CustomerRequest $request, Customer $customer): RedirectResponse
    {
        $customer->update($this->customerData($request, $customer));

        return back()->with('success', "Cliente {$customer->full_name} actualizado.");
    }

    /**
     * DELETE /admin/customers/{customer} — Eliminación LÓGICA (regla del sistema).
     */
    public function destroy(Customer $customer): RedirectResponse
    {
        $customer->delete();

        return back()->with('success', "Cliente {$customer->full_name} eliminado.");
    }

    /**
     * Datos validados listos para guardar, con la ruta de la foto.
     *
     * @return array<string, mixed>
     */
    private function customerData(CustomerRequest $request, ?Customer $customer = null): array
    {
        return ['photo' => $this->storeImage($request, 'photo', 'customers', $customer?->photo)]
            + collect($request->validated())->except(['photo', 'remove_photo'])->all();
    }
}
