<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LoanStatus;
use App\Http\Controllers\Controller;
use App\Models\CollectionRoute;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * RUTAS DE COBRANZA: zonas con su cobrador. Permisos: rutas.ver · rutas.crear · rutas.editar · rutas.eliminar
 */
class CollectionRouteController extends Controller
{
    public function index(Request $request): Response
    {
        $routes = CollectionRoute::with('collector:id,name')
            ->withCount(['loans as active_loans_count' => fn (Builder $q) => $q->where('status', LoanStatus::Active)])
            ->withSum(['loans as portfolio' => fn (Builder $q) => $q->where('status', LoanStatus::Active)], 'total_amount')
            ->withSum(['loans as collected' => fn (Builder $q) => $q->where('status', LoanStatus::Active)], 'paid_amount')
            ->when($request->input('search'), fn ($q, string $search) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('is_active')->orderBy('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/routes/index', [
            'routes' => $routes,
            'filters' => $request->only(['search', 'per_page']),
            'collectors' => self::collectorOptions(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $route = CollectionRoute::create($this->validated($request));

        return back()->with('success', "Ruta {$route->name} creada.");
    }

    public function update(Request $request, CollectionRoute $collectionRoute): RedirectResponse
    {
        $collectionRoute->update($this->validated($request));

        return back()->with('success', "Ruta {$collectionRoute->name} actualizada.");
    }

    public function destroy(CollectionRoute $collectionRoute): RedirectResponse
    {
        if ($collectionRoute->loans()->where('status', LoanStatus::Active)->exists()) {
            return back()->with('error', 'La ruta tiene préstamos vigentes: pásalos a otra ruta antes de eliminarla.');
        }

        $collectionRoute->delete();

        return back()->with('success', "Ruta {$collectionRoute->name} eliminada.");
    }

    /**
     * Usuarios que pueden ser cobradores: los que tienen el permiso de la app de cobranza.
     *
     * @return list<array{id: int, name: string}>
     */
    public static function collectorOptions(): array
    {
        return User::where('is_active', true)->orderBy('name')->get(['id', 'name'])
            ->filter(fn (User $user) => $user->isSuperAdmin() || $user->can('cobranza.ver'))
            ->map(fn (User $user) => ['id' => $user->id, 'name' => $user->name])
            ->values()->all();
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'color' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'description' => ['nullable', 'string', 'max:255'],
            'collector_id' => ['nullable', 'exists:users,id'],
            'is_active' => ['boolean'],
        ], [], ['name' => 'nombre', 'collector_id' => 'cobrador']);
    }
}
