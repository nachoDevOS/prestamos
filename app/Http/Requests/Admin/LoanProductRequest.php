<?php

namespace App\Http\Requests\Admin;

use App\Enums\LateFeeType;
use App\Support\Weekdays;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Formulario de tipo de préstamo (crear y editar). El permiso lo revisa la ruta.
 */
class LoanProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Días de cobro ordenados y sin repetir: ["6", "1"] → [1, 6].
     * Sin mora: el valor y los días de gracia se guardan en cero, aunque el formulario mande otros.
     */
    protected function prepareForValidation(): void
    {
        if (is_array($this->input('collection_weekdays')) && $this->input('collection_weekdays') !== []) {
            $this->merge(['collection_weekdays' => Weekdays::normalize($this->input('collection_weekdays'))]);
        }

        if ($this->input('late_fee_type') === LateFeeType::None->value) {
            $this->merge(['late_fee_value' => 0, 'grace_days' => 0]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'interest_rate' => ['required', 'numeric', 'min:0', 'max:500'],
            'min_amount' => ['required', 'numeric', 'min:0'],
            'max_amount' => ['nullable', 'numeric', 'gt:min_amount'],
            'default_term_days' => ['required', 'integer', 'min:1', 'max:3650'],
            'collection_weekdays' => ['required', 'array', 'min:1'],
            'collection_weekdays.*' => ['integer', 'between:1,7'],
            'skip_holidays' => ['boolean'],
            'late_fee_type' => ['required', Rule::enum(LateFeeType::class)],
            'late_fee_value' => ['required', 'numeric', 'min:0', 'max:100000'],
            'grace_days' => ['required', 'integer', 'min:0', 'max:60'],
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
            'interest_rate' => 'interés',
            'min_amount' => 'monto mínimo',
            'max_amount' => 'monto máximo',
            'default_term_days' => 'días del préstamo',
            'collection_weekdays' => 'días de cobro',
            'late_fee_type' => 'tipo de mora',
            'late_fee_value' => 'mora',
            'grace_days' => 'días de gracia',
        ];
    }
}
