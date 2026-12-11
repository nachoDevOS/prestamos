<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LateFeeType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\LoanProductRequest;
use App\Models\LoanProduct;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * TIPOS DE PRÉSTAMO (tabla loan_products): montos, mora y días sin cobro de cada tipo; interés y plazo (en días de cobro) son solo sugeridos.
 * La frecuencia de cobro se elige en cada préstamo.
 * Permisos: catalogos.ver · catalogos.crear · catalogos.editar · catalogos.eliminar
 */
class LoanProductController extends Controller
{
    public function index(Request $request): Response
    {
        $products = LoanProduct::withCount('loans')
            ->when($request->input('search'), fn ($q, string $search) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('is_active')->orderBy('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/catalogs/loan-products', [
            'products' => $products,
            'filters' => $request->only(['search', 'per_page']),
            'lateFeeTypes' => LateFeeType::options(),
        ]);
    }

    public function store(LoanProductRequest $request): RedirectResponse
    {
        $product = LoanProduct::create($request->validated());

        return back()->with('success', "Tipo de préstamo {$product->name} creado.");
    }

    public function update(LoanProductRequest $request, LoanProduct $loanProduct): RedirectResponse
    {
        $loanProduct->update($request->validated());

        return back()->with('success', "Tipo de préstamo {$loanProduct->name} actualizado. Los préstamos ya hechos conservan sus condiciones.");
    }

    public function destroy(LoanProduct $loanProduct): RedirectResponse
    {
        $loanProduct->delete();

        return back()->with('success', "Tipo de préstamo {$loanProduct->name} eliminado.");
    }
}
