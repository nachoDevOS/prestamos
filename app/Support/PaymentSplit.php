<?php

namespace App\Support;

use App\Enums\PaymentMethod;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * COBRO: cómo se pagó un monto. Efectivo, QR o mixto (parte en efectivo y parte por QR).
 * El efectivo entra a la caja física; el QR se registra en la caja aparte (no suma al efectivo del arqueo).
 *
 * Uso (controlador → servicio):
 *   $request->validate([... , ...PaymentSplit::rules()]);
 *   $payment = PaymentSplit::resolve($data, $totalCents);   // cuando ya se sabe el total
 *   $cash->recordPayment($register, CashMovementType::Sale, $payment, 'Venta VT-1', $sale);
 *
 * En React: <PaymentMethodField /> (resources/js/components/admin/common/payment-method-field.tsx) manda method, cash_amount y qr_amount.
 */
final class PaymentSplit
{
    public function __construct(
        public readonly PaymentMethod $method,
        public readonly int $cashCents,
        public readonly int $qrCents,
    ) {}

    /** Todo en efectivo. */
    public static function cash(int $totalCents): self
    {
        return new self(PaymentMethod::Cash, $totalCents, 0);
    }

    /**
     * Reglas de validación de la forma de pago (los montos de un pago mixto se revisan en resolve(), que conoce el total).
     *
     * @return array<string, list<mixed>>
     */
    public static function rules(): array
    {
        return [
            'method' => ['nullable', Rule::in(array_column(PaymentMethod::checkout(), 'id'))],
            'cash_amount' => ['nullable', 'required_if:method,mixed', 'numeric', 'min:0'],
            'qr_amount' => ['nullable', 'required_if:method,mixed', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public static function attributes(): array
    {
        return ['method' => 'forma de pago', 'cash_amount' => 'monto en efectivo', 'qr_amount' => 'monto por QR'];
    }

    /**
     * Arma el cobro de un total. Sin forma de pago = efectivo.
     * Mixto: efectivo y QR deben ser mayores a 0 y sumar exactamente el total.
     *
     * @param  array{method?: ?string, cash_amount?: float|string|null, qr_amount?: float|string|null}  $data
     */
    public static function resolve(array $data, int $totalCents): self
    {
        $method = PaymentMethod::tryFrom((string) ($data['method'] ?? '')) ?? PaymentMethod::Cash;

        if ($method === PaymentMethod::Qr) {
            return new self(PaymentMethod::Qr, 0, $totalCents);
        }

        if ($method !== PaymentMethod::Mixed) {
            return self::cash($totalCents);
        }

        $cash = Money::cents($data['cash_amount'] ?? 0);
        $qr = Money::cents($data['qr_amount'] ?? 0);

        if ($cash <= 0 || $qr <= 0) {
            throw ValidationException::withMessages(['cash_amount' => 'En pago mixto indica el monto en efectivo y el monto por QR (los dos mayores a 0).']);
        }
        if ($cash + $qr !== $totalCents) {
            throw ValidationException::withMessages(['qr_amount' => 'Efectivo + QR debe sumar '.Money::format($totalCents).' (ahora suma '.Money::format($cash + $qr).').']);
        }

        return new self(PaymentMethod::Mixed, $cash, $qr);
    }

    public function totalCents(): int
    {
        return $this->cashCents + $this->qrCents;
    }

    /**
     * Columnas para guardar en el documento (pawn_payments, sales…).
     *
     * @return array{method: PaymentMethod, cash_amount: string, qr_amount: string}
     */
    public function attributesForRecord(): array
    {
        return ['method' => $this->method, 'cash_amount' => Money::amount($this->cashCents), 'qr_amount' => Money::amount($this->qrCents)];
    }

    /** Texto para recibos: "Efectivo", "QR" o "Mixto (efectivo Bs 100,00 + QR Bs 50,00)". */
    public function description(): string
    {
        return $this->method === PaymentMethod::Mixed
            ? 'Mixto (efectivo '.Money::format($this->cashCents).' + QR '.Money::format($this->qrCents).')'
            : $this->method->label();
    }
}
