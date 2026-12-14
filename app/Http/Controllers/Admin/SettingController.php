<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Holiday;
use App\Models\Setting;
use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CONFIGURACIÓN del negocio (empresa, precio del oro y de la plata, distancia de control) y FERIADOS.
 * Permisos: configuracion.ver · configuracion.editar (feriados: catalogos.crear / catalogos.eliminar)
 */
class SettingController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('admin/configuration/index', [
            'settings' => [...Setting::current(), 'gold_prices' => Setting::goldPrices(), 'silver_prices' => Setting::silverPrices()],
            'holidays' => Holiday::whereYear('date', '>=', now()->year)->orderBy('date')->get(['id', 'date', 'name']),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'company_name' => ['required', 'string', 'max:120'],
            'company_branch' => ['nullable', 'string', 'max:120'],
            'company_phone' => ['nullable', 'string', 'max:40'],
            'company_address' => ['nullable', 'string', 'max:200'],
            'receipt_footer' => ['nullable', 'string', 'max:200'],
            'geofence_meters' => ['required', 'integer', 'min:20', 'max:5000'],
            'gold_prices' => ['present', 'array', $this->validGrades('quilataje', config('lending.metal_grades.gold_prices'))],
            'gold_prices.*' => ['nullable', 'numeric', 'min:0'],
            'silver_prices' => ['present', 'array', $this->validGrades('ley', config('lending.metal_grades.silver_prices'))],
            'silver_prices.*' => ['nullable', 'numeric', 'min:0'],
        ], [], ['company_name' => 'nombre de la empresa', 'geofence_meters' => 'distancia de control', 'gold_prices.*' => 'precio del oro', 'silver_prices.*' => 'precio de la plata']);

        foreach ($data as $key => $value) {
            Setting::put($key, $value);
        }

        return back()->with('success', 'Configuración guardada.');
    }

    /**
     * Las claves de la lista de precios son los quilatajes o leyes: números enteros dentro del rango permitido.
     *
     * @param  array{min: int, max: int}  $range
     */
    private function validGrades(string $name, array $range): Closure
    {
        return function (string $attribute, mixed $prices, Closure $fail) use ($name, $range): void {
            foreach (array_keys((array) $prices) as $grade) {
                if (! ctype_digit((string) $grade) || $grade < $range['min'] || $grade > $range['max']) {
                    $fail("El {$name} {$grade} no es válido: usa un número entre {$range['min']} y {$range['max']}.");
                }
            }
        };
    }

    public function storeHoliday(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date', 'unique:holidays,date'],
            'name' => ['required', 'string', 'max:120'],
        ], ['date.unique' => 'Esa fecha ya está registrada como feriado.'], ['date' => 'fecha', 'name' => 'nombre']);

        Holiday::create($data);

        return back()->with('success', 'Feriado agregado. Los cronogramas nuevos lo saltarán.');
    }

    public function destroyHoliday(Holiday $holiday): RedirectResponse
    {
        $holiday->delete();

        return back()->with('success', 'Feriado quitado.');
    }
}
