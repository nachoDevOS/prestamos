<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/**
 * Ciclo de vida del préstamo:
 *   requested (solicitado) → approved (aprobado) → active (desembolsado, cobrándose) → paid (cancelado)
 *   requested / approved → rejected (rechazado) o cancelled (anulado)
 * "En mora" no es un estado: se calcula con las cuotas vencidas.
 */
enum LoanStatus: string
{
    use HasOptions;

    case Requested = 'requested';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Active = 'active';
    case Paid = 'paid';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Requested => 'Solicitado',
            self::Approved => 'Aprobado',
            self::Rejected => 'Rechazado',
            self::Active => 'Vigente',
            self::Paid => 'Pagado',
            self::Cancelled => 'Anulado',
        };
    }

    /** Color de la etiqueta en React (ToneBadge). */
    public function tone(): string
    {
        return match ($this) {
            self::Requested => 'amber',
            self::Approved => 'violet',
            self::Rejected, self::Cancelled => 'slate',
            self::Active => 'blue',
            self::Paid => 'green',
        };
    }
}
