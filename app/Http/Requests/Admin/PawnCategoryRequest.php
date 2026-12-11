<?php

namespace App\Http\Requests\Admin;

use App\Enums\PawnCategoryKind;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Formulario de categoría de prenda (crear y editar). El permiso lo revisa la ruta.
 */
class PawnCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** Quita datos vacíos o repetidos de la lista de características. */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'features' => collect($this->input('features', []))->map(fn ($f) => trim((string) $f))->filter()->unique()->values()->all(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80'],
            'kind' => ['required', Rule::enum(PawnCategoryKind::class)],
            'monthly_interest_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'loan_to_value' => ['required', 'numeric', 'min:1', 'max:100'],
            'grace_days' => ['required', 'integer', 'min:0', 'max:365'],
            'features' => ['array', 'max:15'],
            'features.*' => ['string', 'max:60'],
            'description' => ['nullable', 'string', 'max:255'],
            'is_active' => ['boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'name' => 'nombre',
            'kind' => 'tipo',
            'monthly_interest_rate' => 'interés mensual',
            'loan_to_value' => '% a prestar',
            'grace_days' => 'días de gracia',
        ];
    }
}
