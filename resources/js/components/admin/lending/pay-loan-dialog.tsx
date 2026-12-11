/**
 * VENTANA DE COBRO de un préstamo (oficina y app del cobrador).
 *
 *   <PayLoanDialog open={…} onClose={…} url={route('admin.loans.pay', loan.code)} summary={summary}
 *       installmentAmount={loan.installment_amount} methods={paymentMethods} />
 *
 * withLocation: antes de enviar pide la ubicación del celular (latitude, longitude, accuracy) — app del cobrador.
 * El reparto (mora y cuotas, de la más antigua a la más nueva) lo hace LoanService::pay en el servidor.
 */
import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { money, toNumber } from '@/lib/money';
import { type LoanSummary, type Option } from '@/types/admin/lending';
import { useForm } from '@inertiajs/react';
import { LoaderCircle, MapPin } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

interface PayLoanDialogProps {
    open: boolean;
    onClose: () => void;
    url: string;
    summary: LoanSummary;
    installmentAmount: string;
    methods: Option[];
    withLocation?: boolean;
}

export interface GpsReading {
    latitude: number;
    longitude: number;
    accuracy: number;
}

/** Pide la ubicación actual; si el celular no la da en 10 s, sigue sin ella (el servidor la marca como faltante). */
export function readLocation(): Promise<GpsReading | null> {
    return new Promise((resolve) => {
        if (!('geolocation' in navigator)) {
            resolve(null);
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) =>
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    accuracy: Math.round(position.coords.accuracy),
                }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
        );
    });
}

export function PayLoanDialog({ open, onClose, url, summary, installmentAmount, methods, withLocation }: PayLoanDialogProps) {
    const [locating, setLocating] = useState(false);
    const { data, setData, post, processing, errors, reset, clearErrors, transform } = useForm({
        amount: '',
        method: String(methods[0]?.id ?? 'cash'),
        notes: '',
    });

    useEffect(() => {
        if (open) {
            reset();
            clearErrors();
            const suggested = toNumber(summary.due_today) > 0 ? summary.due_today : installmentAmount;
            setData('amount', String(Math.min(toNumber(suggested), toNumber(summary.outstanding))));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const submit: FormEventHandler = async (e) => {
        e.preventDefault();
        let gps: GpsReading | null = null;
        if (withLocation) {
            setLocating(true);
            gps = await readLocation();
            setLocating(false);
        }
        transform((d) => ({ ...d, ...(gps ?? {}) }));
        post(url, { preserveScroll: true, onSuccess: () => onClose() });
    };

    const quick = [
        { label: '1 cuota', value: installmentAmount },
        { label: 'Para estar al día', value: summary.due_today },
        { label: 'Cancelar todo', value: summary.outstanding },
    ].filter((option, index, all) => toNumber(option.value) > 0 && all.findIndex((o) => toNumber(o.value) === toNumber(option.value)) === index);

    const busy = processing || locating;

    return (
        <Dialog open={open} onOpenChange={(value) => !value && !busy && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Registrar cobro</DialogTitle>
                        <DialogDescription>
                            Debe {money(summary.outstanding)}
                            {toNumber(summary.late_fee_pending) > 0 && ` (incluye ${money(summary.late_fee_pending)} de mora)`}. Primero se paga la
                            mora y luego las cuotas más antiguas.
                        </DialogDescription>
                    </DialogHeader>

                    <ErrorsAlert keys={['loan', 'cash_register', 'payment']} />

                    <div className="flex flex-wrap gap-2">
                        {quick.map((option) => (
                            <button
                                key={option.label}
                                type="button"
                                onClick={() => setData('amount', String(toNumber(option.value)))}
                                className="bg-muted hover:bg-muted/70 rounded-full px-3 py-1 text-xs font-medium"
                            >
                                {option.label}: <span className="num">{money(option.value)}</span>
                            </button>
                        ))}
                    </div>

                    <Field label="Monto recibido (Bs)" required htmlFor="amount" error={errors.amount}>
                        <Input
                            id="amount"
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min={0.01}
                            value={data.amount}
                            onChange={(e) => setData('amount', e.target.value)}
                            className="num h-12 text-2xl font-bold"
                            autoFocus
                        />
                    </Field>

                    <Field label="Forma de pago" required error={errors.method}>
                        <SimpleSelect options={methods} value={data.method} onChange={(v) => setData('method', v)} />
                    </Field>

                    <Field label="Nota (opcional)" htmlFor="pay-notes" error={errors.notes}>
                        <Textarea id="pay-notes" value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>

                    {withLocation && (
                        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                            <MapPin className="size-3.5" /> Se guarda tu ubicación con el cobro.
                        </p>
                    )}

                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="success" size="lg" disabled={busy || toNumber(data.amount) <= 0}>
                            {busy && <LoaderCircle className="animate-spin" />}
                            {locating ? 'Obteniendo ubicación…' : `Cobrar ${money(data.amount)}`}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
