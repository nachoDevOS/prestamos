<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AddressType;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\CustomerAddress;
use App\Support\UploadLimits;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * LUGARES DEL CLIENTE (negocio, trabajo…) con pin en el mapa y foto de la fachada. Permiso: clientes.editar
 */
class CustomerAddressController extends Controller
{
    public function store(Request $request, Customer $customer): RedirectResponse
    {
        $customer->addresses()->create($this->data($request));

        return back()->with('success', 'Lugar agregado.');
    }

    public function update(Request $request, Customer $customer, CustomerAddress $address): RedirectResponse
    {
        abort_unless($address->customer_id === $customer->id, 404);
        $address->update($this->data($request, $address));

        return back()->with('success', 'Lugar actualizado.');
    }

    public function destroy(Customer $customer, CustomerAddress $address): RedirectResponse
    {
        abort_unless($address->customer_id === $customer->id, 404);
        $address->delete();

        return back()->with('success', 'Lugar eliminado.');
    }

    /**
     * @return array<string, mixed>
     */
    private function data(Request $request, ?CustomerAddress $address = null): array
    {
        $data = $request->validate([
            'type' => ['required', Rule::enum(AddressType::class)->except([AddressType::Home])],
            'address' => ['required', 'string', 'max:255'],
            'reference' => ['nullable', 'string', 'max:255'],
            'visit_hours' => ['nullable', 'string', 'max:80'],
            'latitude' => ['nullable', 'required_with:longitude', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'required_with:latitude', 'numeric', 'between:-180,180'],
            'photo' => ['nullable', 'image', UploadLimits::rule()],
            'remove_photo' => ['nullable', 'boolean'],
        ], UploadLimits::messages(['photo' => 'La foto']), ['type' => 'tipo', 'address' => 'dirección', 'reference' => 'referencia', 'visit_hours' => 'horario', 'photo' => 'foto']);

        return ['photo' => $this->storeImage($request, 'photo', 'customer-places', $address?->photo)]
            + collect($data)->except(['photo', 'remove_photo'])->all();
    }
}
