<?php

namespace App\Models;

use App\Enums\PawnCategoryKind;
use App\Models\Concerns\Auditable;
use Database\Factories\PawnCategoryFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Categoría de prenda (Joyas de oro, Celulares, Motocicletas…): interés mensual, % a prestar sobre el avalúo,
 * días de gracia y los datos que se piden al recibir la prenda (features).
 */
class PawnCategory extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<PawnCategoryFactory> */
    use HasFactory;

    protected $fillable = ['name', 'kind', 'monthly_interest_rate', 'loan_to_value', 'grace_days', 'features', 'description', 'is_active'];

    protected function casts(): array
    {
        return [
            'kind' => PawnCategoryKind::class,
            'monthly_interest_rate' => 'decimal:2',
            'loan_to_value' => 'decimal:2',
            'grace_days' => 'integer',
            'features' => 'array',
            'is_active' => 'boolean',
        ];
    }
}
