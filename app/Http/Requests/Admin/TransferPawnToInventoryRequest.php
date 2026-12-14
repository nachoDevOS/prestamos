<?php

namespace App\Http\Requests\Admin;

use App\Support\SalePrice;
use Illuminate\Foundation\Http\FormRequest;

class TransferPawnToInventoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return ! $this->has('sale_prices') || $this->user()->can('inventario.editar');
    }

    /** @return array<string, list<string|SalePrice>> */
    public function rules(): array
    {
        return [
            'sale_prices' => ['sometimes', 'required', 'array'],
            'sale_prices.*' => ['required', new SalePrice],
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return ['sale_prices' => 'precios de venta', 'sale_prices.*' => 'precio de venta'];
    }
}
