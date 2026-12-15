import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { AttachmentPicker } from '@/components/admin/lending/attachment-picker';
import { CustomerPicker, type PickedCustomer } from '@/components/admin/lending/customer-picker';
import { LoanRequestConfirm, type LoanRequestSummary } from '@/components/admin/lending/loan-request-confirm';
import { WeekdayPicker, weekdaysLabel } from '@/components/admin/lending/weekday-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay, localToday } from '@/lib/format';
import { money, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { type LoanProductOption, type Quote } from '@/types/admin/lending';
import { Head, useForm } from '@inertiajs/react';
import { Calculator, CalendarDays, FilePlus2, LoaderCircle, Paperclip, RefreshCw } from 'lucide-react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

/*
 * PÁGINA: Nueva solicitud de préstamo con simulador  (ruta /admin/loans/create, permiso prestamos.crear)
 * Props: LoanController@create. La simulación usa LoanController@quote (mismas reglas que el desembolso).
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/admin/loans' },
    { title: 'Nueva solicitud', href: '/admin/loans/create' },
];

interface RouteOption {
    id: number;
    name: string;
    color: string;
    collector: { id: number; name: string } | null;
}

interface Props {
    products: LoanProductOption[];
    frequencies: { id: string; name: string }[];
    routes: RouteOption[];
}

/** Cómo se nombran las cuotas según la frecuencia: 4 cuotas semanales, 24 cuotas diarias… */
const INSTALLMENT_NAMES: Record<string, [string, string]> = {
    daily: ['diaria', 'diarias'],
    weekly: ['semanal', 'semanales'],
    biweekly: ['quincenal', 'quincenales'],
    monthly: ['mensual', 'mensuales'],
};

/**
 * Días de cobro que cubre una cuota (igual que PaymentFrequency::collectionDays).
 * Cobrando de lunes a sábado (6 días): semana = 6, quincena = 13, mes = 26.
 */
function collectionDays(frequency: string, weekdaysPerWeek: number): number {
    const perWeek = Math.min(7, Math.max(1, weekdaysPerWeek));
    return { daily: 1, weekly: perWeek, biweekly: Math.round((perWeek * 15) / 7), monthly: Math.round((perWeek * 30) / 7) }[frequency] ?? 1;
}

/** Días de plazo convertidos a cuotas de la frecuencia (igual que PaymentFrequency::installmentsFor): 24 días (Lun a Sáb) = 4 semanas ≈ 2 quincenas ≈ 1 mes. */
function installmentsFor(termDays: number, frequency: string, weekdays: number[]): number {
    return Math.max(1, Math.round(termDays / collectionDays(frequency, weekdays.length)));
}

export default function LoanCreate({ products, frequencies, routes }: Props) {
    const [customer, setCustomer] = useState<PickedCustomer | null>(null);
    const [guarantor, setGuarantor] = useState<PickedCustomer | null>(null);
    const [quote, setQuote] = useState<Quote | null>(null);
    const [quoting, setQuoting] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const today = localToday();

    const { data, setData, post, processing, errors, transform } = useForm({
        customer: '',
        guarantor: '',
        // Sin tipo elegido: al elegirlo se completan plazo, interés y días de cobro sugeridos
        loan_product_id: '',
        collection_route_id: '',
        previous_loan: '',
        principal: '',
        term_days: '',
        // Fecha del préstamo: al desembolsar, las cuotas se cuentan desde aquí (puede ser pasada o futura)
        loan_date: localToday(),
        interest_rate: '',
        frequency: 'daily',
        collection_weekdays: [1, 2, 3, 4, 5, 6],
        notes: '',
        attachment: null as File | null,
    });

    const product = useMemo(() => products.find((p) => String(p.id) === data.loan_product_id) ?? null, [products, data.loan_product_id]);

    const chooseProduct = (id: string) => {
        const next = products.find((p) => String(p.id) === id);
        setData((current) => ({
            ...current,
            loan_product_id: id,
            term_days: next ? String(next.default_term_days) : current.term_days,
            interest_rate: next ? String(toNumber(next.interest_rate)) : current.interest_rate,
            collection_weekdays: next ? next.collection_weekdays : current.collection_weekdays,
        }));
    };

    /**
     * El plazo se escribe en días (sugerido por el tipo) y no cambia con la frecuencia. La frecuencia y los días
     * de cobro solo reparten esos días en cuotas: 24 días = 24 cuotas diarias o 4 semanales. El servidor hace la misma cuenta.
     */
    const termDays = Number(data.term_days);
    const installments = termDays > 0 ? installmentsFor(termDays, data.frequency, data.collection_weekdays) : 0;
    const collectionDayCount = installments * collectionDays(data.frequency, data.collection_weekdays.length);
    const [singular, plural] = INSTALLMENT_NAMES[data.frequency] ?? ['', ''];
    const suggestedDays = product?.default_term_days ?? null;
    const suggestedRate = product ? toNumber(product.interest_rate) : null;
    const rateChanged = suggestedRate !== null && data.interest_rate !== '' && toNumber(data.interest_rate) !== suggestedRate;

    const chooseCustomer = (picked: PickedCustomer | null) => {
        setCustomer(picked);
        setData((current) => ({ ...current, customer: picked?.code ?? '', previous_loan: '' }));
    };

    // Simulación: se pide al servidor 400 ms después del último cambio
    useEffect(() => {
        const principal = toNumber(data.principal);
        const interestRate = data.interest_rate === '' ? null : toNumber(data.interest_rate);
        if (!product || principal <= 0 || termDays <= 0 || interestRate === null || interestRate < 0) {
            setQuote(null);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            setQuoting(true);
            fetch(
                route('admin.loans.quote', {
                    product: product.id,
                    principal,
                    term_days: termDays,
                    loan_date: data.loan_date || today,
                    interest_rate: interestRate,
                    frequency: data.frequency,
                    collection_weekdays: data.collection_weekdays,
                }),
                {
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                },
            )
                .then((response) => (response.ok ? response.json() : null))
                .then((result: Quote | null) => setQuote(result))
                .catch(() => undefined)
                .finally(() => setQuoting(false));
        }, 400);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [product, termDays, installments, data.loan_date, today, data.principal, data.interest_rate, data.frequency, data.collection_weekdays]);

    const renewal = customer?.active_loans.find((l) => l.code === data.previous_loan) ?? null;
    const netCash = renewal ? toNumber(data.principal) - toNumber(renewal.balance) : toNumber(data.principal);

    const register = () => {
        transform((d) => ({
            ...d,
            guarantor: d.guarantor || null,
            previous_loan: d.previous_loan || null,
            collection_route_id: d.collection_route_id || null,
        }));
        // Si el servidor rechaza algo, se cierra el resumen para ver los errores en el formulario
        post(route('admin.loans.store'), { onError: () => setConfirming(false) });
    };

    /** Con la simulación lista se muestra el resumen; si falta algo, se envía igual para ver qué corregir. */
    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (summary) {
            setConfirming(true);
        } else {
            register();
        }
    };

    const route_ = routes.find((r) => String(r.id) === data.collection_route_id) ?? null;
    const summary: LoanRequestSummary | null =
        customer && product && quote
            ? {
                  customer,
                  guarantor,
                  product,
                  loanDate: data.loan_date,
                  isPastDate: data.loan_date < today,
                  routeName: route_ ? (route_.collector ? `${route_.name} · ${route_.collector.name}` : route_.name) : null,
                  frequencyName: frequencies.find((f) => f.id === data.frequency)?.name ?? data.frequency,
                  weekdaysLabel: weekdaysLabel(data.collection_weekdays),
                  termDays,
                  installmentsLabel: `${installments} ${installments === 1 ? `cuota ${singular}` : `cuotas ${plural}`}`,
                  collectionDayCount,
                  principal: toNumber(data.principal),
                  interestRate: toNumber(data.interest_rate),
                  quote,
                  renewal: renewal ? { number: renewal.number, balance: renewal.balance } : null,
                  netCash,
                  attachments: data.attachment ? 1 : 0,
                  notes: data.notes,
              }
            : null;

    const rows = quote ? (showAll ? quote.schedule : quote.schedule.slice(0, 8)) : [];

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Nueva solicitud" />
            <form onSubmit={submit} className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={FilePlus2}
                    title="Nueva solicitud de préstamo"
                    description="Elige el cliente y el tipo de préstamo: el simulador muestra las cuotas y las fechas antes de registrar."
                />

                <ErrorsAlert />

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel>
                            <PanelHeader title="Cliente" description="Titular del préstamo y garante (opcional)." />
                            <div className="grid gap-4 p-4 md:grid-cols-2">
                                <Field label="Titular" required error={errors.customer}>
                                    <CustomerPicker value={customer} onChange={chooseCustomer} />
                                </Field>
                                <Field label="Garante (opcional)" error={errors.guarantor}>
                                    <CustomerPicker
                                        value={guarantor}
                                        exclude={customer?.code}
                                        onChange={(picked) => {
                                            setGuarantor(picked);
                                            setData('guarantor', picked?.code ?? '');
                                        }}
                                        placeholder="Nombre o CI del garante…"
                                    />
                                </Field>

                                {customer && customer.active_loans.length > 0 && (
                                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm md:col-span-2 dark:border-amber-500/40 dark:bg-amber-500/10">
                                        <p className="font-medium text-amber-900 dark:text-amber-200">
                                            <RefreshCw className="mr-1.5 inline size-4" />
                                            El cliente tiene préstamos vigentes. ¿Es una renovación?
                                        </p>
                                        <p className="text-muted-foreground mt-1 text-xs">
                                            Al desembolsar, el saldo del préstamo anterior se descuenta y se le entrega solo la diferencia.
                                        </p>
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            <RenewalOption active={data.previous_loan === ''} onClick={() => setData('previous_loan', '')}>
                                                Préstamo nuevo
                                            </RenewalOption>
                                            {customer.active_loans.map((loan) => (
                                                <RenewalOption
                                                    key={loan.code}
                                                    active={data.previous_loan === loan.code}
                                                    onClick={() => setData('previous_loan', loan.code)}
                                                >
                                                    Renovar {loan.number} · saldo {money(loan.balance)}
                                                </RenewalOption>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </Panel>

                        <Panel>
                            <PanelHeader
                                title="Condiciones"
                                description="Elige cada cuánto cobra. El tipo de préstamo sugiere el plazo en días y el interés: puedes cambiarlos para este cliente."
                            />
                            <div className="grid gap-4 p-4 md:grid-cols-2">
                                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
                                    <Field label="Tipo de préstamo" required error={errors.loan_product_id}>
                                        <SimpleSelect
                                            options={products.map((p) => ({ id: p.id, name: p.name }))}
                                            value={data.loan_product_id}
                                            onChange={chooseProduct}
                                            placeholder="Elige un tipo de préstamo…"
                                        />
                                    </Field>
                                    <Field
                                        label="Fecha del préstamo"
                                        required
                                        htmlFor="loan_date"
                                        error={errors.loan_date}
                                        hint={
                                            data.loan_date < today ? (
                                                <span className="text-amber-600 dark:text-amber-400">Fecha pasada: habrá cuotas vencidas</span>
                                            ) : data.loan_date > today ? (
                                                'Las cuotas se cuentan desde esta fecha'
                                            ) : undefined
                                        }
                                    >
                                        <Input
                                            id="loan_date"
                                            type="date"
                                            value={data.loan_date}
                                            onChange={(e) => setData('loan_date', e.target.value)}
                                        />
                                    </Field>
                                </div>
                                <Field label="Ruta de cobranza" error={errors.collection_route_id} hint="Define qué cobrador lo visita.">
                                    <SimpleSelect
                                        options={routes.map((r) => ({ id: r.id, name: r.collector ? `${r.name} · ${r.collector.name}` : r.name }))}
                                        value={data.collection_route_id}
                                        onChange={(v) => setData('collection_route_id', v)}
                                        placeholder="Sin ruta (cobro en oficina)"
                                    />
                                </Field>
                                <Field
                                    label="Frecuencia de cobro"
                                    required
                                    error={errors.frequency}
                                    hint="Cada cuánto paga el cliente. El plazo sigue igual: cambia la cantidad de cuotas."
                                >
                                    <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {frequencies.map((frequency) => (
                                            <button
                                                key={frequency.id}
                                                type="button"
                                                role="radio"
                                                aria-checked={data.frequency === frequency.id}
                                                onClick={() => setData('frequency', frequency.id)}
                                                className={cn(
                                                    'h-control rounded-md border text-[13px] font-medium transition-colors',
                                                    data.frequency === frequency.id
                                                        ? 'border-primary bg-primary text-primary-foreground'
                                                        : 'hover:bg-muted text-muted-foreground hover:text-foreground',
                                                )}
                                            >
                                                {frequency.name}
                                            </button>
                                        ))}
                                    </div>
                                </Field>
                                <Field
                                    label="Días de cobro"
                                    required
                                    error={errors.collection_weekdays}
                                    hint={`Se cobra: ${weekdaysLabel(data.collection_weekdays)}. Si una cuota cae en otro día, pasa al siguiente día de cobro.`}
                                >
                                    <WeekdayPicker
                                        value={data.collection_weekdays}
                                        onChange={(weekdays) => setData('collection_weekdays', weekdays)}
                                    />
                                </Field>
                                <div className="grid gap-4 md:col-span-2 md:grid-cols-3">
                                    <Field
                                        label="Monto a prestar (Bs)"
                                        required
                                        htmlFor="principal"
                                        error={errors.principal}
                                        hint={
                                            product &&
                                            `Entre ${money(product.min_amount)} y ${product.max_amount ? money(product.max_amount) : 'sin tope'}`
                                        }
                                    >
                                        <Input
                                            id="principal"
                                            type="number"
                                            inputMode="decimal"
                                            min={0}
                                            step="0.01"
                                            value={data.principal}
                                            onChange={(e) => setData('principal', e.target.value)}
                                            placeholder="0,00"
                                            className="num font-semibold"
                                        />
                                    </Field>
                                    <Field
                                        label="Plazo (días)"
                                        required
                                        htmlFor="term_days"
                                        error={errors.term_days ?? (errors as Record<string, string>).installments}
                                        hint={
                                            installments > 0 && (
                                                <span className="grid gap-0.5">
                                                    <span>
                                                        <strong className="text-foreground">
                                                            {installments} {installments === 1 ? `cuota ${singular}` : `cuotas ${plural}`}
                                                        </strong>{' '}
                                                        · {collectionDayCount} días de cobro
                                                    </span>
                                                    {suggestedDays !== null && (
                                                        <SuggestedHint
                                                            text={`Sugerido: ${suggestedDays} días`}
                                                            show={termDays !== suggestedDays}
                                                            onUse={() => setData('term_days', String(suggestedDays))}
                                                        />
                                                    )}
                                                </span>
                                            )
                                        }
                                    >
                                        <Input
                                            id="term_days"
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            max={3650}
                                            value={data.term_days}
                                            onChange={(e) => setData('term_days', e.target.value)}
                                            className="num font-semibold"
                                        />
                                    </Field>
                                    <Field
                                        label="Interés total (%)"
                                        required
                                        htmlFor="interest_rate"
                                        error={errors.interest_rate}
                                        hint={
                                            suggestedRate !== null && (
                                                <SuggestedHint
                                                    text={`Sugerido: ${suggestedRate}%`}
                                                    show={rateChanged}
                                                    onUse={() => setData('interest_rate', String(suggestedRate))}
                                                />
                                            )
                                        }
                                    >
                                        <div className="relative">
                                            <Input
                                                id="interest_rate"
                                                type="number"
                                                inputMode="decimal"
                                                min={0}
                                                max={500}
                                                step="0.01"
                                                value={data.interest_rate}
                                                onChange={(e) => setData('interest_rate', e.target.value)}
                                                className={`num pr-8 font-semibold ${rateChanged ? 'border-amber-500 focus-visible:ring-amber-500/30' : ''}`}
                                            />
                                            <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
                                                %
                                            </span>
                                        </div>
                                    </Field>
                                </div>
                                <Field label="Observaciones" htmlFor="notes" error={errors.notes} className="md:col-span-2">
                                    <Textarea
                                        id="notes"
                                        value={data.notes}
                                        onChange={(e) => setData('notes', e.target.value)}
                                        placeholder="Destino del préstamo, referencias del negocio…"
                                    />
                                </Field>
                            </div>
                            {product && (
                                <div className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 border-t px-4 py-3 text-xs">
                                    <span>
                                        Interés <strong className="text-foreground">fijo</strong> sobre el monto, por todo el plazo
                                    </span>
                                    {product.late_fee_type === 'none' ? (
                                        <span>
                                            <strong className="text-foreground">Sin mora</strong> por atraso
                                        </span>
                                    ) : (
                                        <span>
                                            Mora:{' '}
                                            <strong className="text-foreground">
                                                {product.late_fee_type === 'fixed'
                                                    ? `${money(product.late_fee_value)} por día`
                                                    : `${toNumber(product.late_fee_value)}% de la cuota por día`}
                                            </strong>{' '}
                                            desde {product.grace_days} día{product.grace_days === 1 ? '' : 's'} de gracia
                                        </span>
                                    )}
                                    <span>{product.skip_holidays ? 'No cobra feriados' : 'Cobra feriados'}</span>
                                </div>
                            )}
                        </Panel>

                        <Panel>
                            <PanelHeader
                                icon={Paperclip}
                                title="Archivo (opcional)"
                                description="Una foto o PDF: CI, boleta, garantía… Los demás se suben de a uno desde la ficha."
                            />
                            <div className="p-4">
                                <AttachmentPicker file={data.attachment} onChange={(file) => setData('attachment', file)} error={errors.attachment} />
                            </div>
                        </Panel>
                    </div>

                    {/* Simulador: la tarjeta y el botón quedan fijos juntos al desplazar */}
                    <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20 xl:self-start">
                        <Panel>
                            <PanelHeader
                                icon={Calculator}
                                title="Simulación"
                                aside={quoting && <LoaderCircle className="text-muted-foreground size-4 animate-spin" />}
                            />
                            {quote ? (
                                <>
                                    <div className="grid grid-cols-2 gap-px border-b bg-[var(--border)]">
                                        <QuoteFigure label="Cuota" value={money(quote.installment)} big />
                                        <QuoteFigure label="Total a pagar" value={money(quote.total)} big />
                                        <QuoteFigure label="Interés" value={money(quote.interest)} />
                                        <QuoteFigure label={renewal ? 'Efectivo a entregar' : 'Desembolso'} value={money(netCash)} />
                                    </div>
                                    <div className="max-h-[420px] overflow-auto xl:max-h-[max(10rem,min(420px,calc(100vh-28rem)))]">
                                        <table className="w-full text-[13px]">
                                            <thead className="bg-muted/60 text-muted-foreground sticky top-0 text-left text-[11px] uppercase">
                                                <tr>
                                                    <th className="px-4 py-2">N°</th>
                                                    <th className="px-4 py-2">Vence</th>
                                                    <th className="px-4 py-2 text-right">Cuota</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {rows.map((row) => (
                                                    <tr key={row.number}>
                                                        <td className="num px-4 py-1.5">{row.number}</td>
                                                        <td className="px-4 py-1.5">
                                                            {formatDay(row.due_date, { weekday: 'short', day: '2-digit', month: 'short' })}
                                                        </td>
                                                        <td className="num px-4 py-1.5 text-right">{money(row.amount)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    {quote.schedule.length > 8 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowAll((v) => !v)}
                                            className="text-primary w-full border-t px-4 py-2 text-xs font-medium hover:underline"
                                        >
                                            {showAll ? 'Ver menos' : `Ver las ${quote.schedule.length} cuotas`}
                                        </button>
                                    )}
                                    <p className="text-muted-foreground flex items-center gap-1.5 border-t px-4 py-2.5 text-xs">
                                        <CalendarDays className="size-3.5" /> Cuotas contadas desde el{' '}
                                        {formatDay(data.loan_date || today, { day: '2-digit', month: 'short', year: 'numeric' })}.
                                    </p>
                                </>
                            ) : (
                                <p className="text-muted-foreground p-8 text-center text-sm">
                                    Elige el tipo de préstamo y escribe el monto para ver el cronograma.
                                </p>
                            )}
                        </Panel>

                        <Button type="submit" className="btn-brand w-full" disabled={processing || !customer || !product}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Registrar solicitud
                        </Button>
                    </div>
                </div>
            </form>
            <LoanRequestConfirm
                open={confirming}
                summary={summary}
                processing={processing}
                onClose={() => setConfirming(false)}
                onConfirm={register}
            />
        </AdminLayout>
    );
}

function QuoteFigure({ label, value, big }: { label: string; value: string; big?: boolean }) {
    return (
        <div className="bg-card px-4 py-3">
            <p className="text-muted-foreground text-xs">{label}</p>
            <p className={big ? 'font-display num text-xl font-bold' : 'num text-sm font-semibold'}>{value}</p>
        </div>
    );
}

function RenewalOption({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={
                active
                    ? 'bg-primary text-primary-foreground rounded-full px-3 py-1 text-xs font-medium'
                    : 'bg-card hover:bg-muted rounded-full border px-3 py-1 text-xs font-medium'
            }
        >
            {children}
        </button>
    );
}

/** Texto "Sugerido: …" con un botón para volver al valor sugerido cuando se cambió. */
function SuggestedHint({ text, show, onUse }: { text: string; show: boolean; onUse: () => void }) {
    return (
        <span>
            {text}
            {show && (
                <>
                    {' · '}
                    <button type="button" onClick={onUse} className="text-primary font-medium hover:underline">
                        usar
                    </button>
                </>
            )}
        </span>
    );
}
