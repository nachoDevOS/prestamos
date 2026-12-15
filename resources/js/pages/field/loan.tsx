import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PointsMap, directionsUrl } from '@/components/admin/common/points-map';
import { ToneBadge, type BadgeTone } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { installmentState } from '@/components/admin/lending/installments-table';
import { placeMarkers } from '@/components/admin/lending/map-helpers';
import { PayLoanDialog, readLocation } from '@/components/admin/lending/pay-loan-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import { useUploadLimits } from '@/hooks/use-upload-limits';
import FieldLayout from '@/layouts/field/field-layout';
import { formatDateTime, formatDay, localToday } from '@/lib/format';
import { distance, money, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { type Installment, type LoanPaymentRow, type LoanRow, type LoanSummary, type MapPoint, type Option } from '@/types/admin/lending';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Banknote, Camera, ClipboardX, LoaderCircle, MessageCircle, Navigation, Phone, Printer } from 'lucide-react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

/*
 * PÁGINA: App del cobrador — Cobrar a un cliente  (ruta /cobrador/loans/{code})
 * Props: Field\CollectorController@show. Cobro con GPS, visita sin cobro (no estaba, promesa…), cómo llegar y llamar.
 */

interface FieldLoanDetail extends Omit<LoanRow, 'customer'> {
    installment_amount: string;
    customer: {
        full_name: string;
        document: string;
        full_phone: string | null;
        photo: string | null;
        photo_thumb: string | null;
        address: string | null;
        phone: string | null;
        phone_country_code: string | null;
    };
}

interface Props {
    loan: FieldLoanDetail;
    summary: LoanSummary;
    installments: Installment[];
    payments: LoanPaymentRow[];
    visits: {
        result_label: string;
        result_tone: BadgeTone;
        promise_date: string | null;
        notes: string | null;
        visited_at: string;
        collector: string | null;
    }[];
    points: MapPoint[];
    paymentMethods: Option[];
    visitResults: Option[];
    geofence: number;
    googleMapsKey: string | null;
}

export default function FieldLoan({
    loan,
    summary,
    installments,
    payments,
    visits,
    points,
    paymentMethods,
    visitResults,
    geofence,
    googleMapsKey,
}: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const { flash } = usePage<SharedData>().props;
    const [paying, setPaying] = useState(false);
    const [visiting, setVisiting] = useState(false);
    const markers = useMemo(() => placeMarkers(points), [points]);
    const phone = loan.customer.phone ? `${loan.customer.phone_country_code ?? ''}${loan.customer.phone}`.replace(/\D/g, '') : null;
    const today = localToday();
    const upcoming = installments.filter((i) => toNumber(i.amount) > toNumber(i.paid_amount)).slice(0, 6);

    // Mensaje de WhatsApp con el recibo del último cobro
    const lastPayment = payments.find((p) => !p.voided_at);
    const whatsappText = lastPayment
        ? `Hola ${loan.customer.full_name}, registramos su pago ${lastPayment.number} de ${money(lastPayment.amount)} el ${formatDateTime(lastPayment.paid_at)}. Saldo: ${money(summary.balance)}. ¡Gracias!`
        : `Hola ${loan.customer.full_name}, le recordamos su cuota de ${money(loan.installment_amount)}. Saldo: ${money(summary.balance)}.`;

    return (
        <FieldLayout
            title={loan.customer.full_name}
            subtitle={`${loan.number} · ${loan.installments_label}`}
            back={route('field.index')}
            trackingSeconds={60}
        >
            <Head title={loan.customer.full_name} />
            <ErrorsAlert />

            <div className="bg-card rounded-xl border p-4">
                <div className="flex items-center gap-3">
                    <CustomerAvatar
                        name={loan.customer.full_name}
                        src={imageUrl(loan.customer.photo_thumb)}
                        fullSrc={imageUrl(loan.customer.photo)}
                        className="size-14"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold">{loan.customer.full_name}</p>
                        <p className="text-muted-foreground text-xs">CI {loan.customer.document}</p>
                        {summary.days_late > 0 && <ToneBadge tone="red">{summary.days_late} días de mora</ToneBadge>}
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-500/10">
                        <p className="text-xs text-amber-800 dark:text-amber-300">Para estar al día</p>
                        <p className="font-display num text-2xl font-bold">{money(summary.due_today)}</p>
                    </div>
                    <div className="bg-muted/60 rounded-lg p-3">
                        <p className="text-muted-foreground text-xs">Saldo total</p>
                        <p className="font-display num text-2xl font-bold">{money(summary.outstanding)}</p>
                    </div>
                </div>
                {toNumber(summary.late_fee_pending) > 0 && (
                    <p className="mt-2 text-center text-xs text-rose-600">Incluye {money(summary.late_fee_pending)} de mora</p>
                )}

                {can('cobranza.cobrar') && (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                        <Button variant="success" size="lg" className="h-12 text-base" onClick={() => setPaying(true)}>
                            <Banknote className="size-5!" /> Cobrar
                        </Button>
                        <Button variant="outline" size="lg" className="h-12 text-base" onClick={() => setVisiting(true)}>
                            <ClipboardX className="size-5!" /> Sin cobro
                        </Button>
                    </div>
                )}

                {flash.receipt && (
                    <a
                        href={flash.receipt}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-primary/10 text-primary mt-3 flex items-center justify-center gap-2 rounded-lg p-2.5 text-sm font-medium"
                    >
                        <Printer className="size-4" /> Ver / imprimir recibo
                    </a>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2">
                    {points[0] && (
                        <a
                            href={directionsUrl(points[0].lat, points[0].lng)}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-muted flex flex-col items-center gap-1 rounded-lg p-2 text-xs"
                        >
                            <Navigation className="size-5" /> Ir
                        </a>
                    )}
                    {phone && (
                        <a href={`tel:+${phone}`} className="bg-muted flex flex-col items-center gap-1 rounded-lg p-2 text-xs">
                            <Phone className="size-5" /> Llamar
                        </a>
                    )}
                    {phone && (
                        <a
                            href={`https://wa.me/${phone}?text=${encodeURIComponent(whatsappText)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-muted flex flex-col items-center gap-1 rounded-lg p-2 text-xs"
                        >
                            <MessageCircle className="size-5" /> WhatsApp
                        </a>
                    )}
                </div>
            </div>

            {points.length > 0 && (
                <div className="bg-card overflow-hidden rounded-xl border p-2">
                    <PointsMap
                        apiKey={googleMapsKey}
                        markers={markers}
                        circles={points.map((p) => ({ lat: p.lat, lng: p.lng, radius: geofence }))}
                        className="h-56 w-full"
                    />
                    {points.map((p) => (
                        <p key={`${p.type}-${p.lat}`} className="px-2 pt-2 text-xs">
                            <span className="font-medium">{p.label}:</span> {p.address}
                            {p.reference && <span className="text-muted-foreground"> · {p.reference}</span>}
                            {p.visit_hours && <span className="text-muted-foreground"> · {p.visit_hours}</span>}
                        </p>
                    ))}
                </div>
            )}

            <div className="bg-card overflow-hidden rounded-xl border">
                <p className="border-b px-4 py-2.5 text-sm font-semibold">Próximas cuotas</p>
                <div className="divide-y">
                    {upcoming.map((installment) => {
                        const state = installmentState(installment, today);
                        return (
                            <div key={installment.number} className="flex items-center justify-between px-4 py-2 text-sm">
                                <span>
                                    <span className="num text-muted-foreground mr-2">#{installment.number}</span>
                                    {formatDay(installment.due_date, { weekday: 'short', day: '2-digit', month: 'short' })}
                                </span>
                                <span className="flex items-center gap-2">
                                    <span className="num font-medium">{money(toNumber(installment.amount) - toNumber(installment.paid_amount))}</span>
                                    <ToneBadge tone={state.tone}>{state.label}</ToneBadge>
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="bg-card overflow-hidden rounded-xl border">
                <p className="border-b px-4 py-2.5 text-sm font-semibold">Últimos cobros y visitas</p>
                <div className="divide-y">
                    {payments.map((p) => (
                        <div
                            key={p.code}
                            className={cn('flex items-center justify-between px-4 py-2 text-sm', p.voided_at && 'line-through opacity-50')}
                        >
                            <span>
                                <span className="font-medium">{money(p.amount)}</span>
                                <span className="text-muted-foreground text-xs">
                                    {' '}
                                    · {formatDateTime(p.paid_at)} · {p.collector}
                                    {p.channel === 'field' && ` · a ${distance(p.distance_meters)}`}
                                </span>
                            </span>
                            <a
                                href={route('field.receipt', [loan.code, p.code])}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-icon btn-icon-warning"
                                aria-label="Recibo"
                            >
                                <Printer className="size-4" />
                            </a>
                        </div>
                    ))}
                    {visits.map((v, i) => (
                        <div key={i} className="px-4 py-2 text-sm">
                            <ToneBadge tone={v.result_tone}>{v.result_label}</ToneBadge>
                            <span className="text-muted-foreground text-xs">
                                {' '}
                                {formatDateTime(v.visited_at)} · {v.collector}
                                {v.promise_date && ` · promete ${formatDay(v.promise_date)}`}
                            </span>
                            {v.notes && <p className="text-muted-foreground mt-0.5 text-xs">{v.notes}</p>}
                        </div>
                    ))}
                    {payments.length === 0 && visits.length === 0 && (
                        <p className="text-muted-foreground p-4 text-center text-sm">Sin movimientos todavía.</p>
                    )}
                </div>
            </div>

            <PayLoanDialog
                open={paying}
                onClose={() => setPaying(false)}
                url={route('field.loans.pay', loan.code)}
                summary={summary}
                installmentAmount={loan.installment_amount}
                methods={paymentMethods}
                withLocation
            />
            <VisitDialog open={visiting} onClose={() => setVisiting(false)} loanCode={loan.code} results={visitResults} />
        </FieldLayout>
    );
}

function VisitDialog({ open, onClose, loanCode, results }: { open: boolean; onClose: () => void; loanCode: string; results: Option[] }) {
    const [locating, setLocating] = useState(false);
    const limits = useUploadLimits();
    const { data, setData, post, processing, errors, reset, clearErrors, setError, transform } = useForm<{
        result: string;
        promise_date: string;
        promise_amount: string;
        notes: string;
        photo: File | null;
    }>({ result: String(results[0]?.id ?? 'absent'), promise_date: '', promise_amount: '', notes: '', photo: null });

    useEffect(() => {
        if (open) {
            reset();
            clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const submit: FormEventHandler = async (e) => {
        e.preventDefault();
        setLocating(true);
        const gps = await readLocation();
        setLocating(false);
        transform((d) => ({ ...d, ...(gps ?? {}) }));
        post(route('field.loans.visit', loanCode), { preserveScroll: true, forceFormData: true, onSuccess: () => onClose() });
    };

    const busy = processing || locating;

    return (
        <Dialog open={open} onOpenChange={(value) => !value && !busy && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Visita sin cobro</DialogTitle>
                        <DialogDescription>Queda registrada con tu ubicación y la hora.</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-2">
                        {results.map((result) => (
                            <button
                                key={result.id}
                                type="button"
                                onClick={() => setData('result', String(result.id))}
                                className={cn(
                                    'rounded-lg border p-3 text-sm font-medium',
                                    data.result === String(result.id) ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                                )}
                            >
                                {result.name}
                            </button>
                        ))}
                    </div>
                    {data.result === 'promise' && (
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="¿Cuándo pagará?" required error={errors.promise_date}>
                                <Input
                                    type="date"
                                    min={localToday()}
                                    value={data.promise_date}
                                    onChange={(e) => setData('promise_date', e.target.value)}
                                />
                            </Field>
                            <Field label="¿Cuánto? (Bs)" error={errors.promise_amount}>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={data.promise_amount}
                                    onChange={(e) => setData('promise_amount', e.target.value)}
                                />
                            </Field>
                        </div>
                    )}
                    <Field label="Nota" error={errors.notes}>
                        <Textarea
                            value={data.notes}
                            onChange={(e) => setData('notes', e.target.value)}
                            placeholder="Ej: El negocio estaba cerrado"
                            className="min-h-[56px]"
                        />
                    </Field>
                    <Field label="Foto (opcional)" error={errors.photo}>
                        <label className="hover:bg-muted h-control flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-sm">
                            <Camera className="text-muted-foreground size-4" />
                            <span className="truncate">{data.photo ? data.photo.name : 'Foto del lugar'}</span>
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="sr-only"
                                onChange={(e) => {
                                    const file = e.target.files?.[0] ?? null;
                                    const tooLarge = file ? limits.sizeError(file) : undefined;
                                    if (tooLarge) {
                                        e.target.value = '';
                                        setError('photo', tooLarge);
                                        return;
                                    }
                                    clearErrors('photo');
                                    setData('photo', file);
                                }}
                            />
                        </label>
                    </Field>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" size="lg" disabled={busy}>
                            {busy && <LoaderCircle className="animate-spin" />}
                            {locating ? 'Obteniendo ubicación…' : 'Registrar visita'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
