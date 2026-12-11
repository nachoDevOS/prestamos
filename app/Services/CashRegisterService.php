<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Enums\CashRegisterStatus;
use App\Models\CashMovement;
use App\Models\CashRegister;
use App\Models\Sequence;
use App\Models\User;
use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * CAJA: abrir, registrar movimientos y cerrar con arqueo.
 * Todo dinero que entra o sale del negocio pasa por record(): así el saldo siempre cuadra.
 */
class CashRegisterService
{
    /**
     * Abre una caja para un cajero con el efectivo inicial (que se cuenta por billetes y monedas).
     *
     * @param  array<string, int>  $breakdown  {"200": 3, "100": 5}
     */
    public function open(User $cashier, int $openingCents, array $breakdown = [], ?string $notes = null): CashRegister
    {
        if ($this->openFor($cashier)) {
            throw ValidationException::withMessages(['user_id' => "{$cashier->name} ya tiene una caja abierta. Debe cerrarla primero."]);
        }

        return DB::transaction(function () use ($cashier, $openingCents, $breakdown, $notes) {
            $register = CashRegister::create([
                'number' => Sequence::next('cash_register', 'CJ'),
                'user_id' => $cashier->id,
                'status' => CashRegisterStatus::Open,
                'opening_amount' => Money::amount($openingCents),
                'opening_breakdown' => $breakdown ?: null,
                'opened_at' => now(),
                'notes' => $notes,
            ]);

            if ($openingCents > 0) {
                $this->record($register, CashMovementType::Opening, $openingCents, 'Efectivo de apertura');
            }

            return $register;
        });
    }

    /** Caja abierta del usuario, o null. */
    public function openFor(User $user): ?CashRegister
    {
        return CashRegister::open()->where('user_id', $user->id)->latest('id')->first();
    }

    /** Caja abierta del usuario; si no tiene, error de validación con un mensaje claro. */
    public function requireOpenFor(User $user): CashRegister
    {
        return $this->openFor($user)
            ?? throw ValidationException::withMessages(['cash_register' => 'No tienes una caja abierta. Abre tu caja para registrar movimientos de dinero.']);
    }

    /**
     * Registra un movimiento. Las salidas no pueden dejar la caja en negativo.
     */
    public function record(CashRegister $register, CashMovementType $type, int $cents, string $concept, ?Model $source = null, ?string $category = null): CashMovement
    {
        if ($cents <= 0) {
            throw ValidationException::withMessages(['amount' => 'El monto debe ser mayor a cero.']);
        }

        if (! $register->isOpen()) {
            throw ValidationException::withMessages(['cash_register' => "La caja {$register->number} está cerrada."]);
        }

        if ($type->direction() === 'out' && $register->balanceCents() < $cents) {
            throw ValidationException::withMessages([
                'amount' => 'Saldo insuficiente en caja: hay '.Money::format($register->balanceCents()).' y se necesitan '.Money::format($cents).'.',
            ]);
        }

        return $register->movements()->create([
            'type' => $type,
            'direction' => $type->direction(),
            'amount' => Money::amount($cents),
            'concept' => $concept,
            'category' => $category,
            'source_type' => $source?->getMorphClass(),
            'source_id' => $source?->getKey(),
            'occurred_at' => now(),
        ]);
    }

    /**
     * Cierra la caja con el arqueo: lo contado contra lo que dice el sistema.
     *
     * @param  array<string, int>  $breakdown
     */
    public function close(CashRegister $register, int $countedCents, array $breakdown, ?string $notes, User $closedBy): CashRegister
    {
        if (! $register->isOpen()) {
            throw ValidationException::withMessages(['cash_register' => 'La caja ya está cerrada.']);
        }

        $expected = $register->balanceCents();

        $register->update([
            'status' => CashRegisterStatus::Closed,
            'closed_at' => now(),
            'closedUser_id' => $closedBy->id,
            'expected_amount' => Money::amount($expected),
            'counted_amount' => Money::amount($countedCents),
            'difference' => Money::amount($countedCents - $expected),
            'closing_breakdown' => $breakdown ?: null,
            'notes' => trim(($register->notes ? $register->notes."\n" : '').($notes ?? '')) ?: null,
        ]);

        return $register;
    }

    /**
     * Total en centavos de un conteo de billetes y monedas: {"200": 2, "0.50": 3} → 41150.
     *
     * @param  array<string, int|string|null>  $breakdown
     */
    public static function breakdownCents(array $breakdown): int
    {
        return collect($breakdown)->map(fn ($quantity, $denomination) => Money::cents((string) $denomination) * (int) $quantity)->sum();
    }
}
