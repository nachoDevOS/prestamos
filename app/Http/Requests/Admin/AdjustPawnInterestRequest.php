<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdjustPawnInterestRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'decimal:0,2', 'between:0,999999999999.99'],
            'reason' => ['required', 'string', 'max:500'],
            'expected_version' => ['required', 'integer', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return ['amount' => 'nuevo interés', 'reason' => 'motivo', 'expected_version' => 'versión del interés'];
    }
}
