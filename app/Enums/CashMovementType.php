<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

/**
 * Tipo de movimiento de caja. Cada uno entra (in) o sale (out): el saldo de la caja es entradas − salidas.
 */
enum CashMovementType: string
{
    use HasOptions;

    case Opening = 'opening';
    case Deposit = 'deposit';
    case Withdrawal = 'withdrawal';
    case Expense = 'expense';
    case LoanDisbursement = 'loan_disbursement';
    case LoanPayment = 'loan_payment';
    case LoanPaymentVoid = 'loan_payment_void';
    case CollectorSettlement = 'collector_settlement';
    case PawnDisbursement = 'pawn_disbursement';
    case PawnPayment = 'pawn_payment';
    case Sale = 'sale';

    public function label(): string
    {
        return match ($this) {
            self::Opening => 'Apertura',
            self::Deposit => 'Ingreso',
            self::Withdrawal => 'Retiro',
            self::Expense => 'Gasto',
            self::LoanDisbursement => 'Desembolso de préstamo',
            self::LoanPayment => 'Cobro de préstamo',
            self::LoanPaymentVoid => 'Anulación de cobro',
            self::CollectorSettlement => 'Rendición de cobrador',
            self::PawnDisbursement => 'Desembolso de empeño',
            self::PawnPayment => 'Pago de empeño',
            self::Sale => 'Venta',
        };
    }

    public function direction(): string
    {
        return match ($this) {
            self::Opening, self::Deposit, self::LoanPayment, self::CollectorSettlement, self::PawnPayment, self::Sale => 'in',
            self::Withdrawal, self::Expense, self::LoanDisbursement, self::LoanPaymentVoid, self::PawnDisbursement => 'out',
        };
    }

    /**
     * Los que se registran a mano desde la caja (el resto los crea el sistema).
     *
     * @return list<self>
     */
    public static function manual(): array
    {
        return [self::Deposit, self::Withdrawal, self::Expense];
    }
}
