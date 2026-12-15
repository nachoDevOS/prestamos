/**
 * FORMA DE PAGO (global): Efectivo, QR o Mixto (parte en efectivo y parte por QR).
 * Se usa en todo cobro que entra a caja: pagos de empeño, ventas… El servidor lo valida con App\Support\PaymentSplit.
 *
 *   const { data, setData } = useForm({ ...otros, ...EMPTY_PAYMENT });
 *   <PaymentMethodField total={total} value={data} onChange={(payment) => setData((d) => ({ ...d, ...payment }))} errors={errors} />
 *   <Button disabled={paymentProblem(data, total) !== null}>Cobrar</Button>
 *
 * Mixto: al escribir el efectivo, el QR se completa con lo que falta (y al revés). Los dos deben ser mayores a 0 y sumar el total.
 */
import { RequiredMark } from '@/components/admin/common/field';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { Banknote, QrCode, SplitSquareHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';

export type PaymentMethod = 'cash' | 'qr' | 'mixed';

/** Campos que se envían al servidor (mismos nombres que PaymentSplit::rules()). */
export type PaymentInput = { method: PaymentMethod; cash_amount: string; qr_amount: string };

export const EMPTY_PAYMENT: PaymentInput = { method: 'cash', cash_amount: '', qr_amount: '' };

const METHODS: { id: PaymentMethod; name: string; icon: LucideIcon }[] = [
    { id: 'cash', name: 'Efectivo', icon: Banknote },
    { id: 'qr', name: 'QR', icon: QrCode },
    { id: 'mixed', name: 'Mixto', icon: SplitSquareHorizontal },
];

const cents = (value: string | number) => Math.round(toNumber(value) * 100);
const fromCents = (value: number) => (Math.max(0, value) / 100).toFixed(2);

/** Por qué el pago no se puede enviar todavía, o null si está bien. Sirve para desactivar el botón de cobrar. */
export function paymentProblem(value: PaymentInput, total: number): string | null {
    if (value.method !== 'mixed') return null;
    const cash = cents(value.cash_amount);
    const qr = cents(value.qr_amount);
    if (cash <= 0 || qr <= 0) return 'Indica el monto en efectivo y el monto por QR (los dos mayores a 0).';
    if (cash + qr !== cents(total)) return `Efectivo + QR debe sumar ${money(total)} (ahora suma ${money((cash + qr) / 100)}).`;
    return null;
}

interface PaymentMethodFieldProps {
    /** Total a cobrar en bolivianos */
    total: number;
    value: PaymentInput;
    onChange: (value: PaymentInput) => void;
    errors?: Partial<Record<'method' | 'cash_amount' | 'qr_amount', string>>;
    className?: string;
}

export function PaymentMethodField({ total, value, onChange, errors = {}, className }: PaymentMethodFieldProps) {
    const totalCents = cents(total);

    // Si cambia el total en un pago mixto, el efectivo se mantiene y el QR completa lo que falta
    useEffect(() => {
        if (value.method === 'mixed' && value.cash_amount !== '') {
            const qr = fromCents(totalCents - cents(value.cash_amount));
            if (qr !== value.qr_amount) onChange({ ...value, qr_amount: qr });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [totalCents]);

    const choose = (method: PaymentMethod) => onChange({ method, cash_amount: '', qr_amount: '' });

    const changeCash = (cash: string) => onChange({ ...value, cash_amount: cash, qr_amount: cash === '' ? '' : fromCents(totalCents - cents(cash)) });
    const changeQr = (qr: string) => onChange({ ...value, qr_amount: qr, cash_amount: qr === '' ? '' : fromCents(totalCents - cents(qr)) });

    const problem = value.method === 'mixed' && (value.cash_amount !== '' || value.qr_amount !== '') ? paymentProblem(value, total) : null;

    return (
        <div className={cn('grid gap-2', className)}>
            <span className="text-sm leading-none font-medium">
                Forma de pago <RequiredMark />
            </span>
            <div role="radiogroup" aria-label="Forma de pago" className="grid grid-cols-3 gap-2">
                {METHODS.map(({ id, name, icon: Icon }) => (
                    <Button
                        key={id}
                        type="button"
                        variant="outline"
                        role="radio"
                        aria-checked={value.method === id}
                        onClick={() => choose(id)}
                        className={cn(
                            'text-muted-foreground max-md:flex-col max-md:gap-0.5 max-md:px-1',
                            value.method === id &&
                                'border-primary bg-primary/10 text-primary ring-primary/30 hover:bg-primary/10 hover:text-primary dark:bg-primary/10 ring-1',
                        )}
                    >
                        <Icon className="size-4" />
                        {name}
                    </Button>
                ))}
            </div>
            <InputError message={errors.method} />

            {value.method === 'mixed' && (
                <div className="bg-muted/40 grid grid-cols-2 gap-3 rounded-lg border p-3">
                    <label className="grid gap-1">
                        <span className="text-muted-foreground text-xs">
                            Efectivo (Bs) <RequiredMark />
                        </span>
                        <Input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={value.cash_amount}
                            onChange={(e) => changeCash(e.target.value)}
                            onKeyDown={(e) => ['-', '+', 'e', 'E'].includes(e.key) && e.preventDefault()}
                            placeholder="0,00"
                            className="num"
                            aria-invalid={Boolean(errors.cash_amount)}
                        />
                    </label>
                    <label className="grid gap-1">
                        <span className="text-muted-foreground text-xs">
                            QR (Bs) <RequiredMark />
                        </span>
                        <Input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={value.qr_amount}
                            onChange={(e) => changeQr(e.target.value)}
                            onKeyDown={(e) => ['-', '+', 'e', 'E'].includes(e.key) && e.preventDefault()}
                            placeholder="0,00"
                            className="num"
                            aria-invalid={Boolean(errors.qr_amount)}
                        />
                    </label>
                    <p className={cn('col-span-2 text-xs', problem ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                        {problem ?? `Total ${money(total)}: el efectivo entra a la caja y el QR se registra aparte.`}
                    </p>
                    <InputError className="col-span-2" message={errors.cash_amount ?? errors.qr_amount} />
                </div>
            )}
            {value.method === 'qr' && (
                <p className="text-muted-foreground text-xs">Se registra en la caja como QR: no suma al efectivo del arqueo.</p>
            )}
        </div>
    );
}
