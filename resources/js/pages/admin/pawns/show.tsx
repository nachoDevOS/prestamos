import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, Detail, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { EMPTY_PAYMENT, PaymentMethodField, paymentProblem } from '@/components/admin/common/payment-method-field';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime, formatDay } from '@/lib/format';
import { money, moneyShort, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem } from '@/types';
import { type CustomerBrief, type OpenCashRegister, type PawnRow, type PawnStatement } from '@/types/admin/lending';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Banknote, CalendarClock, Gavel, Gem, LoaderCircle, Percent, Printer, Wallet } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Ficha del empeño  (ruta /admin/pawns/{code}, permiso empenos.ver)
 * Props: PawnController@show. Cobros: interés (renueva), amortización y rescate. Adjudicar cuando venció la gracia.
 */

interface PawnDetail extends PawnRow {
    monthly_interest_rate: string;
    term_months: number;
    grace_days: number;
    storage_location: string | null;
    notes: string | null;
    redeemed_at: string | null;
    forfeited_at: string | null;
    created_at: string;
    disbursed_at: string;
    interest_paid_until: string;
    registered_by: string | null;
    customer: CustomerBrief & { full_phone: string | null };
}

interface PawnItemRow {
    id: number;
    description: string;
    quantity: number;
    weight_grams: string | null;
    karat: number | null;
    silver_purity: number | null;
    features: Record<string, string> | null;
    appraised_value: string;
    loan_amount: string | null;
    monthly_interest_rate: string | null;
    photo: string | null;
    category: string | null;
    status_label: string;
}

interface InterestPeriod {
    period_number: number;
    start_date: string;
    end_date: string;
    principal_balance: string;
    interest_rate: string;
    interest_amount: string;
    receipt: string | null;
    paid_at: string | null;
}

interface PawnPaymentRow {
    code: string;
    number: string;
    months_paid: number;
    interest_amount: string;
    principal_amount: string;
    amount: string;
    paid_at: string;
    notes: string | null;
    interest_paid_until: string;
    type_label: string;
    /** "Efectivo", "QR" o "Mixto (efectivo Bs … + QR Bs …)" */
    method_label: string;
}

interface Props {
    pawn: PawnDetail;
    statement: PawnStatement;
    items: PawnItemRow[];
    payments: PawnPaymentRow[];
    interests: InterestPeriod[];
    cashRegister: OpenCashRegister;
}

export default function PawnShow({ pawn, statement, items, payments, interests, cashRegister }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const [paying, setPaying] = useState(false);
    const [forfeiting, setForfeiting] = useState(false);
    const isActive = pawn.status === 'active';

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Empeños', href: '/admin/pawns' },
        { title: pawn.number, href: route('admin.pawns.show', pawn.code) },
    ];

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={`Empeño ${pawn.number}`} />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Gem}
                    title={
                        <span className="flex flex-wrap items-center gap-3">
                            Empeño <span className="font-mono">{pawn.number}</span>
                            <ToneBadge tone={pawn.status_tone} dot>
                                {pawn.status_label}
                            </ToneBadge>
                            {statement.is_expired && <ToneBadge tone="red">Para adjudicar</ToneBadge>}
                        </span>
                    }
                    description={pawn.items_summary}
                    actions={
                        isActive && (
                            <>
                                {statement.is_expired && can('empenos.adjudicar') && (
                                    <Button variant="eliminar" onClick={() => setForfeiting(true)}>
                                        <Gavel /> Adjudicar
                                    </Button>
                                )}
                                {can('empenos.cobrar') && (
                                    <Button variant="success" size="lg" onClick={() => setPaying(true)} disabled={!cashRegister}>
                                        <Banknote /> Cobrar
                                    </Button>
                                )}
                            </>
                        )
                    }
                />

                <ErrorsAlert />
                {isActive && !cashRegister && can('empenos.cobrar') && <NoCashRegisterNotice action="cobrar" />}

                {isActive && (
                    <StatGrid>
                        <StatCard
                            icon={Wallet}
                            label="Capital pendiente"
                            value={moneyShort(pawn.principal_balance)}
                            hint={`Prestado: ${money(pawn.principal)}`}
                        />
                        <StatCard
                            icon={Percent}
                            label="Interés a la fecha"
                            value={moneyShort(statement.interest_due)}
                            hint={`${statement.months_due} mes(es) · ${money(statement.monthly_interest)}/mes`}
                            tone="amber"
                        />
                        <StatCard icon={Banknote} label="Para rescatar hoy" value={moneyShort(statement.redemption_amount)} tone="green" colorValue />
                        <StatCard
                            icon={CalendarClock}
                            label="Fecha límite"
                            value={formatDay(pawn.due_date)}
                            hint={
                                statement.days_overdue > 0
                                    ? `Vencido hace ${statement.days_overdue} d · adjudicable desde ${formatDay(statement.forfeitable_on)}`
                                    : `Interés pagado hasta ${formatDay(pawn.interest_paid_until)}`
                            }
                            tone={statement.days_overdue > 0 ? 'red' : 'blue'}
                        />
                    </StatGrid>
                )}

                <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel>
                            <div className="flex items-center gap-3 p-4">
                                <CustomerAvatar
                                    name={pawn.customer.full_name}
                                    src={imageUrl(pawn.customer.photo_thumb)}
                                    fullSrc={imageUrl(pawn.customer.photo)}
                                    className="size-14"
                                />
                                <div className="min-w-0">
                                    <Link href={route('admin.customers.show', pawn.customer.code)} className="font-semibold hover:underline">
                                        {pawn.customer.full_name}
                                    </Link>
                                    <p className="text-muted-foreground text-xs">CI {pawn.customer.document}</p>
                                    {pawn.customer.full_phone && <p className="text-muted-foreground text-xs">{pawn.customer.full_phone}</p>}
                                </div>
                            </div>
                        </Panel>
                        <Panel>
                            <PanelHeader title="Condiciones" />
                            <div className="grid grid-cols-2 gap-4 p-4">
                                <Detail label="Avalúo">{money(pawn.appraised_total)}</Detail>
                                <Detail label="Prestado">{money(pawn.principal)}</Detail>
                                <Detail label="Interés mensual">
                                    {toNumber(pawn.monthly_interest_rate).toLocaleString('es-BO', { maximumFractionDigits: 2 })}%
                                </Detail>
                                <Detail label="Plazo">{pawn.term_months} mes(es)</Detail>
                                <Detail label="Fecha de empeño">{formatDay(pawn.disbursed_at)}</Detail>
                                <Detail label="Días de gracia">{pawn.grace_days}</Detail>
                                <Detail label="Bóveda">{pawn.storage_location ?? '—'}</Detail>
                                <Detail label="Registró">{pawn.registered_by ?? '—'}</Detail>
                            </div>
                            {pawn.notes && <p className="border-t px-4 py-3 text-sm whitespace-pre-line">{pawn.notes}</p>}
                        </Panel>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel className="overflow-hidden">
                            <PanelHeader title="Prendas" description={`${items.length} en este empeño`} />
                            <div className="divide-y">
                                {items.map((item) => (
                                    <div key={item.id} className="flex gap-4 px-4 py-4">
                                        {item.photo ? (
                                            <a href={imageUrl(item.photo) ?? '#'} target="_blank" rel="noreferrer" className="shrink-0">
                                                <img
                                                    src={imageUrl(item.photo) ?? ''}
                                                    alt={item.description}
                                                    className="size-16 rounded-lg object-cover"
                                                />
                                            </a>
                                        ) : (
                                            <div className="bg-muted flex size-16 shrink-0 items-center justify-center rounded-lg">
                                                <Gem className="text-muted-foreground size-6" />
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-medium">
                                                    {item.quantity > 1 && `${item.quantity} × `}
                                                    {item.description}
                                                </p>
                                                <ToneBadge>{item.status_label}</ToneBadge>
                                            </div>
                                            <p className="text-muted-foreground text-xs">
                                                {item.category}
                                                {item.weight_grams && ` · ${toNumber(item.weight_grams)} g`}
                                                {item.karat && ` · ${item.karat} K`}
                                                {item.silver_purity && ` · plata ${item.silver_purity}`}
                                            </p>
                                            {item.features && Object.keys(item.features).length > 0 && (
                                                <p className="text-muted-foreground mt-1 text-xs">
                                                    {Object.entries(item.features)
                                                        .map(([key, value]) => `${key}: ${value}`)
                                                        .join(' · ')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="num font-semibold">{money(item.appraised_value)}</p>
                                            {item.loan_amount !== null && (
                                                <p className="text-muted-foreground num text-xs">Prestado {money(item.loan_amount)}</p>
                                            )}
                                            {item.monthly_interest_rate !== null && (
                                                <p className="text-muted-foreground num text-xs">{toNumber(item.monthly_interest_rate)}% mensual</p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Panel>

                        <Panel className="overflow-hidden">
                            <PanelHeader title="Intereses por mes" />
                            <div className="max-h-80 overflow-auto">
                                <DataTable
                                    head={
                                        <>
                                            <Th>Mes</Th>
                                            <Th>Período de cobro</Th>
                                            <Th align="right">Capital</Th>
                                            <Th align="right">Tasa</Th>
                                            <Th align="right">Interés</Th>
                                            <Th>Estado</Th>
                                            <Th>Recibo</Th>
                                        </>
                                    }
                                >
                                    {interests.map((period) => (
                                        <tr key={period.period_number}>
                                            <Td>{period.period_number}</Td>
                                            <Td className="whitespace-nowrap">
                                                {formatDay(period.start_date)} – {formatDay(period.end_date)}
                                            </Td>
                                            <Td align="right">{money(period.principal_balance)}</Td>
                                            <Td align="right">{toNumber(period.interest_rate)}%</Td>
                                            <Td align="right" className="font-semibold">
                                                {money(period.interest_amount)}
                                            </Td>
                                            <Td>
                                                <ToneBadge tone={period.receipt ? 'green' : isActive ? 'amber' : 'slate'}>
                                                    {period.receipt ? 'Pagado' : isActive ? 'Pendiente' : 'Sin cobro'}
                                                </ToneBadge>
                                            </Td>
                                            <Td>
                                                <span className="font-mono">{period.receipt ?? '—'}</span>
                                                {period.paid_at && <p className="text-muted-foreground text-xs">{formatDateTime(period.paid_at)}</p>}
                                            </Td>
                                        </tr>
                                    ))}
                                    {!interests.length && <EmptyRow colSpan={7} text="Todavía no hay períodos de interés registrados." />}
                                </DataTable>
                            </div>
                        </Panel>

                        <Panel className="overflow-hidden">
                            <PanelHeader title="Pagos" />
                            <DataTable
                                head={
                                    <>
                                        <Th>Recibo</Th>
                                        <Th>Fecha</Th>
                                        <Th>Concepto</Th>
                                        <Th align="right">Interés</Th>
                                        <Th align="right">Capital</Th>
                                        <Th align="right">Total</Th>
                                        <Th align="right">Acciones</Th>
                                    </>
                                }
                            >
                                {payments.map((payment) => (
                                    <tr key={payment.code}>
                                        <Td className="font-mono font-medium">{payment.number}</Td>
                                        <Td className="whitespace-nowrap">{formatDateTime(payment.paid_at)}</Td>
                                        <Td>
                                            <p>{payment.type_label}</p>
                                            <p className="text-muted-foreground text-xs">{payment.method_label}</p>
                                            {payment.months_paid > 0 && (
                                                <p className="text-muted-foreground text-xs">
                                                    Interés pagado hasta {formatDay(payment.interest_paid_until)}
                                                </p>
                                            )}
                                        </Td>
                                        <Td align="right">{money(payment.interest_amount)}</Td>
                                        <Td align="right">{money(payment.principal_amount)}</Td>
                                        <Td align="right" className="font-semibold">
                                            {money(payment.amount)}
                                        </Td>
                                        <Td>
                                            <RowActions>
                                                <ActionButton
                                                    icon={Printer}
                                                    label="Imprimir recibo"
                                                    onClick={() => window.open(route('admin.pawns.receipt', [pawn.code, payment.code]), '_blank')}
                                                />
                                            </RowActions>
                                        </Td>
                                    </tr>
                                ))}
                                {payments.length === 0 && <EmptyRow colSpan={7} text="Todavía no hay pagos." />}
                            </DataTable>
                        </Panel>
                    </div>
                </div>
            </div>

            {isActive && <PawnPayDialog open={paying} onClose={() => setPaying(false)} pawn={pawn} statement={statement} />}

            <ConfirmDialog
                open={forfeiting}
                onClose={() => setForfeiting(false)}
                title={`¿Adjudicar el empeño ${pawn.number}?`}
                description="El cliente pierde las prendas: pasan al inventario de venta con su costo (capital pendiente). No se puede deshacer."
                confirmLabel="Adjudicar"
                destructive
                onConfirm={(done) => router.post(route('admin.pawns.forfeit', pawn.code), {}, { preserveScroll: true, onFinish: done })}
            />
        </AdminLayout>
    );
}

/** Cobro del empeño: interés (renueva), amortización (interés al día + capital) o rescate (todo). */
function PawnPayDialog({ open, onClose, pawn, statement }: { open: boolean; onClose: () => void; pawn: PawnDetail; statement: PawnStatement }) {
    const monthly = toNumber(statement.monthly_interest);
    const balance = toNumber(pawn.principal_balance);
    const redemptionMonths = statement.redemption_months;

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        months: '0',
        principal_amount: '0',
        notes: '',
        ...EMPTY_PAYMENT,
    });

    useEffect(() => {
        if (open) {
            reset();
            clearErrors();
            setData((d) => ({ ...d, months: String(Math.min(statement.months_due, 24)), principal_amount: '0' }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const total = Number(data.months) * monthly + toNumber(data.principal_amount);

    const suggestedMonths = Math.min(24, Math.max(statement.months_due, 1));
    const presets = [
        {
            label: statement.months_due ? `Interés (${suggestedMonths} ${suggestedMonths === 1 ? 'mes' : 'meses'})` : 'Adelantar 1 mes',
            months: suggestedMonths,
            principal: 0,
        },
        ...(redemptionMonths <= 24 ? [{ label: 'Rescate total', months: redemptionMonths, principal: balance }] : []),
    ];

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.pawns.pay', pawn.code), { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && !processing && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Cobrar empeño {pawn.number}</DialogTitle>
                        <DialogDescription>
                            Interés {money(monthly)} por mes. Debe {statement.months_due} mes(es). Para pagar capital primero se pone al día el
                            interés.
                        </DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['pawn', 'cash_register']} />

                    <div className="flex flex-wrap gap-2">
                        {presets.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                    setData((d) => ({ ...d, months: String(preset.months), principal_amount: preset.principal.toFixed(2) }))
                                }
                                className="bg-muted hover:bg-muted/70 rounded-full px-3 py-1 text-xs font-medium"
                            >
                                {preset.label}: <span className="num">{money(preset.months * monthly + preset.principal)}</span>
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Meses de interés" required error={errors.months}>
                            <Input
                                type="number"
                                min={0}
                                max={24}
                                value={data.months}
                                onChange={(e) => setData('months', e.target.value)}
                                className="num"
                            />
                        </Field>
                        <Field label="Capital (Bs)" error={errors.principal_amount} hint={`Pendiente ${money(balance)}`}>
                            <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={data.principal_amount}
                                onChange={(e) => setData('principal_amount', e.target.value)}
                                className="num"
                            />
                        </Field>
                    </div>
                    {Number(data.months) > statement.months_due && (
                        <p className="text-muted-foreground text-sm">
                            {statement.redemption_months > statement.months_due && toNumber(data.principal_amount) === balance
                                ? 'El rescate el mismo día incluye un mes mínimo de interés.'
                                : 'Este cobro incluye interés adelantado.'}
                        </p>
                    )}
                    <Field label="Nota (opcional)" error={errors.notes}>
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>

                    <div className="bg-muted/50 flex items-center justify-between rounded-lg p-3">
                        <span className="text-sm">
                            {toNumber(data.principal_amount) >= balance && balance > 0 ? 'Rescate: se devuelven las prendas' : 'Total a cobrar'}
                        </span>
                        <span className="font-display num text-2xl font-bold">{money(total)}</span>
                    </div>

                    <PaymentMethodField total={total} value={data} onChange={(payment) => setData((d) => ({ ...d, ...payment }))} errors={errors} />

                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="success" size="lg" disabled={processing || total <= 0 || paymentProblem(data, total) !== null}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Cobrar {money(total)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
