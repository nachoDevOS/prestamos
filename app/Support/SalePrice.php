<?php

namespace App\Support;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/** Precio de venta en bolivianos enteros. La columna decimal(14,2) admite 12 cifras enteras. */
final class SalePrice implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ((! is_int($value) && ! is_string($value)) || ! preg_match('/\A[1-9][0-9]{0,11}\z/', (string) $value)) {
            $fail('Ingresá un precio de venta entero, mayor que cero y de hasta 12 cifras.');
        }
    }

    public static function suggested(string $appraisal): int
    {
        return min(999999999999, max(1, intdiv(Money::cents($appraisal) + 50, 100)));
    }
}
