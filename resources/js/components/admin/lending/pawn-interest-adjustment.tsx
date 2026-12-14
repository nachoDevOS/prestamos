import { Field } from '@/components/admin/common/field';
import { ActionButton } from '@/components/admin/common/row-actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime, formatDay } from '@/lib/format';
import { money, sumMoney, toNumber } from '@/lib/money';
import { useForm } from '@inertiajs/react';
import { History, LoaderCircle, Pencil, Percent } from 'lucide-react';
import { FormEventHandler, useState } from 'react';

interface Adjustment {
    previous_amount: string;
    new_amount: string;
    reason: string;
    author: string | null;
    created_at: string;
}

export interface InterestPeriod {
    period_number: number;
    start_date: string;
    end_date: string;
    principal_balance: string;
    interest_rate: string;
    interest_amount: string;
    original_amount: string;
    adjustments: Adjustment[];
    receipt: string | null;
    paid_at: string | null;
}

interface Props {
    period: InterestPeriod;
    pawnCode: string;
    editable?: boolean;
}

export function PawnInterestAdjustment({ period, pawnCode, editable = false }: Props) {
    const [open, setOpen] = useState(false);
    if (!editable && !period.adjustments.length) return null;

    return (
        <>
            <ActionButton
                icon={editable ? Pencil : History}
                tone={editable ? 'warning' : 'default'}
                label={`${editable ? 'Ajustar interés' : 'Ver ajustes'} del mes ${period.period_number}`}
                onClick={() => setOpen(true)}
            />
            {open && <AdjustmentDialog period={period} pawnCode={pawnCode} editable={editable} close={() => setOpen(false)} />}
        </>
    );
}

function AdjustmentDialog({ period, pawnCode, editable, close }: Props & { close: () => void }) {
    const { data, setData, post, processing, errors, clearErrors } = useForm({
        amount: period.interest_amount,
        reason: '',
        expected_version: period.adjustments.length,
    });
    const original = toNumber(period.original_amount);
    const amount = toNumber(data.amount);
    const valid = /^\d+(\.\d{1,2})?$/.test(data.amount) && amount <= original;
    const changed = amount !== toNumber(period.interest_amount);
    const stale = data.expected_version !== period.adjustments.length;
    const missingLetters = Math.max(0, 15 - (data.reason.match(/\p{L}/gu)?.length ?? 0));
    const disabled = !editable || processing || stale || !valid || !changed || missingLetters > 0;
    const changeAmount = (value: string) => {
        setData('amount', value);
        clearErrors('amount');
    };
    const submit: FormEventHandler = (event) => {
        event.preventDefault();
        if (disabled) return;
        post(route('admin.pawns.interests.adjust', { pawn: pawnCode, period: period.period_number }), {
            preserveScroll: true,
            onSuccess: close,
        });
    };

    return (
        <Dialog open onOpenChange={(value) => !value && !processing && close()}>
            <DialogContent className="pawn-dialog bg-card max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl p-0">
                <form onSubmit={submit}>
                    <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b p-5 pr-10 text-left">
                        <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                            <Percent className="size-5" />
                        </span>
                        <div className="space-y-1.5">
                            <DialogTitle>
                                {editable ? 'Ajustar interés' : 'Historial de ajustes'} · Mes {period.period_number}
                            </DialogTitle>
                            <DialogDescription>
                                {formatDay(period.start_date)} – {formatDay(period.end_date)}
                            </DialogDescription>
                        </div>
                    </DialogHeader>
                    <div className="grid min-w-0 gap-4 p-5">
                        <dl className="bg-muted/40 grid grid-cols-2 divide-x rounded-lg border py-3">
                            <div className="px-4">
                                <dt className="text-muted-foreground text-xs">Interés original</dt>
                                <dd className="num mt-1 font-semibold">{money(original)}</dd>
                            </div>
                            <div className="px-4">
                                <dt className="text-muted-foreground text-xs">{period.receipt ? 'Interés cobrado' : 'Interés actual'}</dt>
                                <dd className="num mt-1 font-semibold">{money(period.interest_amount)}</dd>
                            </div>
                        </dl>
                        {editable && (
                            <>
                                <Field
                                    label="Nuevo interés (Bs)"
                                    htmlFor="interest-amount"
                                    required
                                    error={
                                        errors.amount ??
                                        (!valid && data.amount ? 'Ingresá entre Bs 0 y ' + money(original) + ' con hasta dos decimales.' : undefined)
                                    }
                                >
                                    <div className="grid grid-cols-[1fr_auto] gap-2 sm:flex">
                                        <Input
                                            id="interest-amount"
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            max={original}
                                            step="0.01"
                                            required
                                            value={data.amount}
                                            onChange={(event) => changeAmount(event.target.value)}
                                            onFocus={(event) => event.target.select()}
                                            className="num col-span-2 min-w-24 flex-1 font-semibold"
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={data.amount !== '' && amount === 0}
                                            onClick={() => changeAmount('0')}
                                        >
                                            Condonar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={amount === original}
                                            onClick={() => changeAmount(period.original_amount)}
                                        >
                                            Restaurar original
                                        </Button>
                                    </div>
                                </Field>
                                <p aria-live="polite" className="flex justify-between text-sm">
                                    <span>Descuento sobre el original</span>
                                    <strong className="num">{valid ? money(sumMoney([original, -amount])) : '—'}</strong>
                                </p>
                                <Field
                                    label="Motivo"
                                    htmlFor="interest-reason"
                                    required
                                    error={errors.reason}
                                    hint={
                                        <span id="interest-reason-hint" aria-live="polite">
                                            Mínimo 15 letras
                                            {missingLetters > 0 &&
                                                data.reason &&
                                                (missingLetters === 1 ? ' · Falta 1 letra' : ` · Faltan ${missingLetters} letras`)}
                                        </span>
                                    }
                                >
                                    <Textarea
                                        id="interest-reason"
                                        aria-describedby="interest-reason-hint"
                                        required
                                        minLength={15}
                                        maxLength={500}
                                        value={data.reason}
                                        onChange={(event) => {
                                            setData('reason', event.target.value);
                                            clearErrors('reason');
                                        }}
                                        placeholder="Explicá el motivo del cambio"
                                        className="min-h-16"
                                    />
                                </Field>
                                <p className="text-muted-foreground text-sm">
                                    {valid && amount === 0
                                        ? 'Este mes quedará condonado y se incluirá en el próximo cobro o rescate.'
                                        : 'El cambio se aplica solo a este mes. La tasa y los próximos meses se mantienen.'}{' '}
                                    Guardar el ajuste no mueve caja.
                                </p>
                                {stale && (
                                    <p role="alert" className="text-destructive text-sm">
                                        El interés cambió. Cerrá y volvé a abrir el ajuste.
                                    </p>
                                )}
                            </>
                        )}
                        {period.adjustments.length > 0 && (
                            <details open={!editable} className="border-t pt-3 text-sm">
                                <summary className="cursor-pointer font-medium">Historial de ajustes ({period.adjustments.length})</summary>
                                <ol className="divide-y">
                                    {[...period.adjustments].reverse().map((entry, index) => (
                                        <li key={period.adjustments.length - index} className="space-y-1 py-3">
                                            <p className="num font-semibold">
                                                {money(entry.previous_amount)} → {money(entry.new_amount)}
                                            </p>
                                            <p className="wrap-anywhere">{entry.reason}</p>
                                            <p className="text-muted-foreground text-xs">
                                                {entry.author ?? 'Sistema'} · {formatDateTime(entry.created_at)}
                                            </p>
                                        </li>
                                    ))}
                                </ol>
                            </details>
                        )}
                    </div>
                    <DialogFooter className="bg-muted/30 flex-row flex-wrap justify-end gap-2 border-t px-5 py-4 sm:space-x-0">
                        <Button variant="outline" type="button" onClick={close} disabled={processing}>
                            {editable ? 'Cancelar' : 'Cerrar'}
                        </Button>
                        {editable && (
                            <Button type="submit" disabled={disabled}>
                                {processing && <LoaderCircle className="animate-spin" />}
                                {amount === 0 && valid ? 'Confirmar condonación' : 'Guardar ajuste'}
                            </Button>
                        )}
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
