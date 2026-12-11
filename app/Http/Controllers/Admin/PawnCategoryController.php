<?php

namespace App\Http\Controllers\Admin;

use App\Enums\PawnCategoryKind;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\PawnCategoryRequest;
use App\Models\PawnCategory;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CATEGORÍAS DE PRENDA: joyas, electrónicos, vehículos… con su interés, % a prestar y datos a pedir.
 * Permisos: catalogos.ver · catalogos.crear · catalogos.editar · catalogos.eliminar
 */
class PawnCategoryController extends Controller
{
    public function index(Request $request): Response
    {
        $categories = PawnCategory::query()
            ->when($request->input('search'), fn ($q, string $search) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('is_active')->orderBy('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/catalogs/pawn-categories', [
            'categories' => $categories,
            'filters' => $request->only(['search', 'per_page']),
            'kinds' => PawnCategoryKind::options(),
        ]);
    }

    public function store(PawnCategoryRequest $request): RedirectResponse
    {
        $category = PawnCategory::create($request->validated());

        return back()->with('success', "Categoría {$category->name} creada.");
    }

    public function update(PawnCategoryRequest $request, PawnCategory $pawnCategory): RedirectResponse
    {
        $pawnCategory->update($request->validated());

        return back()->with('success', "Categoría {$pawnCategory->name} actualizada.");
    }

    public function destroy(PawnCategory $pawnCategory): RedirectResponse
    {
        $pawnCategory->delete();

        return back()->with('success', "Categoría {$pawnCategory->name} eliminada.");
    }
}
