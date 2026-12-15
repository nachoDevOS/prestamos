<?php

namespace App\Http\Requests\Admin;

use App\Models\PawnCategory;
use App\Support\SalePrice;
use App\Support\UploadLimits;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class InventoryItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'pawn_category' => ['bail', 'required', 'integer', Rule::exists(PawnCategory::class, 'id')->withoutTrashed()->where('is_active', true)],
            'cost' => ['bail', 'required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'sale_price' => ['required', new SalePrice],
            'quantity' => $this->isMethod('post') ? ['required', 'integer', 'between:1,50'] : ['prohibited'],
            'photo' => ['nullable', 'image', 'mimes:jpeg,jpg,png,bmp,webp,gif,avif', UploadLimits::rule()],
            'remove_photo' => ['nullable', 'boolean'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $validator->errors()->has('sale_price') && $this->integer('sale_price') <= 0) {
                    $validator->errors()->add('sale_price', 'El precio de venta debe ser mayor que cero.');
                }
            },
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'pawn_category.required' => 'Elegí una categoría.',
            'pawn_category.exists' => 'Elegí una categoría activa.',
            'quantity.between' => 'La cantidad debe estar entre 1 y 50.',
            'quantity.prohibited' => 'La cantidad solo se indica al registrar.',
            'cost.min' => 'El costo no puede ser negativo.',
            ...UploadLimits::messages(['photo' => 'La foto']),
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return [
            'name' => 'nombre',
            'description' => 'descripción',
            'pawn_category' => 'categoría',
            'cost' => 'costo',
            'sale_price' => 'precio de venta',
            'quantity' => 'cantidad',
            'photo' => 'foto',
            'remove_photo' => 'quitar foto',
        ];
    }
}
