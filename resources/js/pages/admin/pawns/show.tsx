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
import { PawnInterestAdjustment, type InterestPeriod } from '@/components/admin/lending/pawn-interest-adjustment';
import { PrintPawnContract } from '@/components/admin/lending/print-pawn-contract';
import { SalePriceField } from '@/components/admin/lending/sale-price-field';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import { useIsMobile } from '@/hooks/use-mobile';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime, formatDay } from '@/lib/format';
import { money, sumMoney, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem } from '@/types';
import { type CustomerBrief, type OpenCashRegister, type PawnRow, type PawnStatement } from '@/types/admin/lending';
import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Banknote,
    CalendarClock,
    Download,
    FileText,
    Gem,
    LoaderCircle,
    PackageOpen,
    PackagePlus,
    Pencil,
    Percent,
    Printer,
    Trash2,
    TriangleAlert,
    Wallet,
} from 'lucide-react';
import { FormEventHandler, useRef, useState } from 'react';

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
    proposed_date: string | null;
    disbursed_at: string | null;
    approved_at: string | null;
    approved_by: string | null;
    interest_paid_until: string | null;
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
    suggested_sale_price: number;
    loan_amount: string | null;
    monthly_interest_rate: string | null;
    photo: string | null;
    full_photo: string | null;
    category: string | null;
    status_label: string;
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
    contract: { reconstructed: boolean; created_at: string } | null;
    cashRegister: OpenCashRegister;
}

type PaymentMode = 'interest' | 'redeem' | 'other';

function monthCount(count: number) {
    return count === 1 ? '1 mes' : `${count} meses`;
}

export default function PawnShow({ pawn, statement, items, payments, interests, contract, cashRegister }: Props) {
    const can = useCan();
    const mobile = useIsMobile();
    const [section, setSection] = useState<'payments' | 'items' | 'details'>('payments');
    const imageUrl = useStorageUrl();
    const [paying, setPaying] = useState<PaymentMode | null>(null);
    const [selection, setSelection] = useState({ until: pawn.interest_paid_until, count: 0 });
    const pending = interests.filter((period) => !period.receipt).sort((a, b) => a.period_number - b.period_number);
    const history = interests.filter((period) => period.receipt || pawn.status !== 'active');
    const limit = Math.min(statement.payment_month_limit, pending.length);
    const count = selection.until === pawn.interest_paid_until ? Math.min(selection.count, limit) : 0;
    const select = (count: number) => setSelection({ until: pawn.interest_paid_until, count });
    const selected = pending.slice(0, count);
    const subtotal = sumMoney(selected.map((period) => period.interest_amount));
    const [pendingAction, setPendingAction] = useState<'approve' | 'delete' | null>(null);
    const isPending = pawn.status === 'pending';
    const startDate = isPending ? pawn.proposed_date : pawn.disbursed_at;
    const interestStart = startDate ? `el ${formatDay(startDate)}` : 'el día de la aprobación';
    const reference = pawn.number ?? pawn.code;
    const isActive = pawn.status === 'active';

    const compact = mobile && isActive;
    const showPayments = !compact || section === 'payments';
    const showItems = !compact || section === 'items';
    const showDetails = !compact || section === 'details';
    const canAdjust = isActive && can('empenos.ajustar_interes');
    const adjusted = pending.some((period) => period.original_amount !== period.interest_amount);
    const canCollect = isActive && can('empenos.cobrar');
    const contractUrl = route('admin.pawns.contract', pawn.code);
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Empeños', href: '/admin/pawns' },
        { title: reference, href: route('admin.pawns.show', pawn.code) },
    ];

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={`Empeño ${reference}`} />
            <div className="pawn-screen flex w-full min-w-0 flex-1 flex-col gap-3 p-3 md:gap-4 md:p-4">
                <PageHeader
                    className={
                        compact
                            ? 'pawn-heading surface flex-col items-stretch rounded-xl p-3 sm:flex-col sm:items-stretch [&>div:first-child>div]:w-full [&>div:last-child:empty]:hidden'
                            : 'pawn-heading max-md:flex-col max-md:items-stretch'
                    }
                    icon={compact ? undefined : Gem}
                    title={
                        <span className="flex flex-wrap items-center gap-2 md:gap-3">
                            <Link
                                href={route('admin.pawns.index')}
                                aria-label="Volver a empeños"
                                className="-my-2 -ml-2 grid size-11 place-items-center rounded-md md:hidden"
                            >
                                <ArrowLeft className="size-5" />
                            </Link>
                            <span className="hidden md:inline">Empeño</span>
                            <span className="font-mono max-md:text-base">{reference}</span>
                            <ToneBadge tone={pawn.status_tone} dot>
                                {pawn.status_label}
                            </ToneBadge>
                            {statement.is_expired && !compact && <ToneBadge tone="red">Para inventario</ToneBadge>}
                        </span>
                    }
                    description={
                        compact ? (
                            <MobilePawnSummary pawn={pawn} statement={statement} />
                        ) : (
                            <span className="wrap-anywhere">{pawn.items_summary}</span>
                        )
                    }
                    actions={
                        isPending ? (
                            <>
                                {can('empenos.editar') && (
                                    <Button asChild variant="editar">
                                        <Link href={route('admin.pawns.edit', pawn.code)}>
                                            <Pencil /> Editar
                                        </Link>
                                    </Button>
                                )}
                                {can('empenos.eliminar') && (
                                    <Button variant="eliminar" onClick={() => setPendingAction('delete')}>
                                        <Trash2 /> Eliminar
                                    </Button>
                                )}
                            </>
                        ) : (
                            isActive && (
                                <>
                                    {statement.is_expired && can('empenos.adjudicar') && (
                                        <InventoryTransferDialog pawn={pawn} items={items} contractUrl={contract ? contractUrl : null} />
                                    )}
                                    {can('empenos.cobrar') && (
                                        <Button
                                            variant="success"
                                            onClick={() => setPaying('redeem')}
                                            disabled={!cashRegister || statement.redemption_months > statement.payment_month_limit}
                                        >
                                            <Gem /> {compact ? 'Rescatar' : items.length === 1 ? 'Rescatar prenda' : 'Rescatar todas las prendas'}
                                        </Button>
                                    )}
                                </>
                            )
                        )
                    }
                />

                <ErrorsAlert />
                {isPending && (
                    <>
                        <ErrorsAlert keys={['amount', 'draft_version']} />
                        <Panel className="flex flex-wrap items-center justify-between gap-4 p-4">
                            <div>
                                <p className="text-muted-foreground text-sm">Monto propuesto</p>
                                <p className="num text-2xl font-bold">{money(pawn.principal)}</p>
                                <p className="text-muted-foreground text-sm">
                                    El plazo y los intereses se calculan desde {interestStart}. Al aprobar se entrega el dinero y se emite el
                                    contrato.
                                </p>
                            </div>
                            {can('empenos.aprobar') &&
                                (cashRegister ? (
                                    <div className="grid gap-1 max-md:w-full">
                                        <Button variant="success" onClick={() => setPendingAction('approve')}>
                                            <Banknote /> Aprobar e iniciar
                                        </Button>
                                        <span className="text-muted-foreground text-xs">
                                            Caja {cashRegister.number} · Disponible {money(cashRegister.balance)}
                                        </span>
                                    </div>
                                ) : (
                                    <NoCashRegisterNotice action="aprobar el empeño" />
                                ))}
                        </Panel>
                        <ConfirmDialog
                            open={pendingAction !== null}
                            onClose={() => setPendingAction(null)}
                            title={pendingAction === 'approve' ? '¿Aprobar e iniciar el empeño?' : '¿Eliminar este pendiente?'}
                            description={
                                pendingAction === 'approve'
                                    ? 'Se descontarán ' +
                                      money(pawn.principal) +
                                      ' de la caja ' +
                                      cashRegister?.number +
                                      ' para ' +
                                      pawn.customer.full_name +
                                      `. El plazo y los intereses se calculan desde ${interestStart}. Una vez aprobado ya no podrás editarlo ni eliminarlo.`
                                    : pawn.customer.full_name + ' · ' + pawn.items_summary
                            }
                            destructive={pendingAction === 'delete'}
                            confirmLabel={pendingAction === 'approve' ? 'Aprobar y desembolsar' : 'Eliminar'}
                            onConfirm={(done) =>
                                pendingAction === 'approve'
                                    ? router.post(
                                          route('admin.pawns.approve', pawn.code),
                                          { draft_version: pawn.draft_version, register: cashRegister?.code },
                                          { onFinish: done },
                                      )
                                    : router.delete(route('admin.pawns.destroy', pawn.code), {
                                          data: { draft_version: pawn.draft_version },
                                          onFinish: done,
                                      })
                            }
                        />
                    </>
                )}
                {isActive && !cashRegister && can('empenos.cobrar') && <NoCashRegisterNotice action="cobrar" />}

                {isActive && !compact && (
                    <StatGrid>
                        <StatCard
                            icon={Wallet}
                            label="Capital pendiente"
                            value={money(pawn.principal_balance)}
                            hint={`Prestado: ${money(pawn.principal)}`}
                        />
                        <StatCard
                            icon={Percent}
                            label="Interés pendiente"
                            value={money(statement.interest_due)}
                            hint={`${monthCount(statement.months_due)} · ${adjusted ? 'Con ajustes' : money(statement.monthly_interest) + '/mes'}`}
                            tone="amber"
                        />
                        <StatCard icon={Banknote} label="Para rescatar hoy" value={money(statement.redemption_amount)} tone="green" colorValue />
                        <StatCard
                            icon={CalendarClock}
                            label="Fecha límite"
                            className="[&_p:last-child]:whitespace-normal"
                            value={formatDay(pawn.due_date)}
                            hint={
                                statement.days_overdue > 0
                                    ? `Vencido hace ${statement.days_overdue} d · Para inventario desde el ${formatDay(statement.forfeitable_on)}`
                                    : !payments.some((payment) => payment.months_paid > 0)
                                      ? `Empeñado el ${formatDay(pawn.disbursed_at)}`
                                      : `Interés pagado hasta ${formatDay(pawn.interest_paid_until)}`
                            }
                            tone={statement.days_overdue > 0 ? 'red' : 'blue'}
                        />
                    </StatGrid>
                )}

                {compact && (
                    <div role="group" aria-label="Secciones del empeño" className="bg-muted grid grid-cols-3 rounded-xl border p-1">
                        {(
                            [
                                ['payments', 'Cobros'],
                                ['items', `Prendas (${items.length})`],
                                ['details', 'Detalles'],
                            ] as const
                        ).map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={section === value}
                                onClick={() => setSection(value)}
                                className="text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary h-11 rounded-lg text-sm font-semibold aria-pressed:shadow-sm"
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                )}
                <div className="grid grid-cols-1 gap-3 md:gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
                    <div className={showDetails ? 'flex min-w-0 flex-col gap-4' : 'hidden'}>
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
                        {contract && (
                            <Panel>
                                <PanelHeader
                                    icon={FileText}
                                    title="Contrato de empeño"
                                    description={contract.reconstructed ? 'Reconstruido con los datos disponibles' : 'Emitido al aprobar el empeño'}
                                />
                                <div className="grid gap-2 p-4">
                                    <Button asChild>
                                        <a href={contractUrl} target="_blank" rel="noopener noreferrer">
                                            <FileText /> Ver contrato
                                        </a>
                                    </Button>
                                    <div className="flex flex-wrap gap-2">
                                        <PrintPawnContract code={pawn.code} />
                                        <Button variant="outline" className="flex-1" asChild>
                                            <a href={route('admin.pawns.contract', { pawn: pawn.code, download: 1 })}>
                                                <Download /> Descargar PDF
                                            </a>
                                        </Button>
                                    </div>
                                    <p className="text-muted-foreground text-xs">
                                        Elegí 2 copias al imprimir, una para el cliente y otra para la empresa.
                                    </p>
                                </div>
                            </Panel>
                        )}
                        <Panel>
                            <PanelHeader title="Condiciones" />
                            <div className="grid grid-cols-2 gap-4 p-4">
                                <Detail label="Avalúo">{money(pawn.appraised_total)}</Detail>
                                <Detail label={isPending ? 'Propuesto' : 'Prestado'}>{money(pawn.principal)}</Detail>
                                <Detail label="Interés mensual">
                                    {toNumber(pawn.monthly_interest_rate).toLocaleString('es-BO', { maximumFractionDigits: 2 })}%
                                </Detail>
                                <Detail label="Plazo">{pawn.term_months} mes(es)</Detail>
                                <Detail label="Fecha del empeño">{startDate ? formatDay(startDate) : 'Al aprobar'}</Detail>
                                {pawn.approved_at && (
                                    <>
                                        <Detail label="Aprobó">{pawn.approved_by}</Detail>
                                        <Detail label="Aprobación">{formatDateTime(pawn.approved_at)}</Detail>
                                    </>
                                )}
                                <Detail label="Días de gracia">{pawn.grace_days}</Detail>
                                <Detail label="Bóveda">{pawn.storage_location ?? '—'}</Detail>
                                <Detail label="Registró">{pawn.registered_by ?? '—'}</Detail>
                            </div>
                            {pawn.notes && <p className="border-t px-4 py-3 text-sm whitespace-pre-line">{pawn.notes}</p>}
                        </Panel>
                    </div>

                    <div className={showPayments || showItems ? 'flex min-w-0 flex-col gap-4' : 'hidden'}>
                        {isActive && (
                            <Panel className={showPayments ? 'overflow-hidden' : 'hidden'}>
                                <PanelHeader
                                    icon={mobile ? undefined : Percent}
                                    title="Intereses generados"
                                    description={
                                        pending.length
                                            ? canCollect
                                                ? mobile
                                                    ? 'Tocá el último mes a cobrar.'
                                                    : 'Marcá hasta qué mes querés cobrar. Se incluyen los anteriores pendientes.'
                                                : 'Del más antiguo al más reciente.'
                                            : 'El cliente está al día.'
                                    }
                                    aside={
                                        canCollect &&
                                        limit > 0 && (
                                            <Button variant="outline" onClick={() => select(count === limit ? 0 : limit)}>
                                                {count === limit
                                                    ? mobile
                                                        ? 'Limpiar'
                                                        : 'Limpiar selección'
                                                    : pending.length > limit
                                                      ? `Marcar los primeros ${limit}`
                                                      : mobile
                                                        ? 'Todos'
                                                        : 'Marcar todos'}
                                            </Button>
                                        )
                                    }
                                />
                                {pending.length > statement.payment_month_limit && (
                                    <p className="px-4 py-2 text-sm">
                                        Podés cobrar hasta 24 meses con interés por recibo. Para rescatar, cobrá primero los meses anteriores.
                                    </p>
                                )}
                                <div className="max-h-80 divide-y overflow-y-auto">
                                    {pending.map((period, index) => (
                                        <div
                                            key={period.period_number}
                                            className={`flex items-center gap-2 px-3 py-3 text-sm md:gap-3 md:px-4 ${index < count ? 'bg-primary/5' : ''} ${canCollect && index < limit ? 'hover:bg-muted/60' : ''}`}
                                        >
                                            <label
                                                className={`flex min-w-0 flex-1 items-center gap-2 md:gap-3 ${canCollect && index < limit ? 'cursor-pointer' : ''}`}
                                            >
                                                {canCollect && (
                                                    <Checkbox
                                                        aria-label={`Mes ${period.period_number} hasta ${formatDay(period.end_date)}`}
                                                        checked={index < count}
                                                        disabled={index >= limit}
                                                        onCheckedChange={(checked) => select(checked ? index + 1 : index)}
                                                    />
                                                )}
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-1 md:gap-2">
                                                        <span className="font-semibold">Mes {period.period_number}</span>
                                                        {period.original_amount === period.interest_amount ? (
                                                            <ToneBadge tone="amber" className="max-md:hidden">
                                                                Pendiente
                                                            </ToneBadge>
                                                        ) : (
                                                            <ToneBadge tone="blue">
                                                                {toNumber(period.interest_amount) === 0 ? 'Condonado' : 'Con descuento'}
                                                            </ToneBadge>
                                                        )}
                                                    </div>
                                                    <p className="mt-1 text-xs">
                                                        {mobile ? 'Hasta ' : formatDay(period.start_date) + ' – '}
                                                        {formatDay(period.end_date)}
                                                    </p>
                                                </div>
                                                <div className="num max-md:wrap-anywhere text-right max-md:max-w-[45%]">
                                                    <p className="font-semibold">{money(period.interest_amount)}</p>
                                                    <p className="text-muted-foreground text-xs">
                                                        {period.original_amount !== period.interest_amount ? (
                                                            <s>{money(period.original_amount)}</s>
                                                        ) : (
                                                            <>
                                                                {toNumber(period.interest_rate)}% de {money(period.principal_balance)}
                                                            </>
                                                        )}
                                                    </p>
                                                </div>
                                            </label>
                                            <PawnInterestAdjustment
                                                period={period}
                                                pawnCode={pawn.code}
                                                editable={canAdjust && toNumber(period.original_amount) > 0}
                                            />
                                        </div>
                                    ))}
                                </div>
                                {pending.some((period) => toNumber(period.interest_amount) === 0 && toNumber(period.original_amount) > 0) && (
                                    <p className="text-muted-foreground border-t px-4 py-2 text-xs">
                                        Los meses condonados se incluyen en el próximo cobro o rescate sin sumar interés.
                                    </p>
                                )}
                                {canCollect && (
                                    <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 border-t p-3 md:p-4">
                                        {limit > 0 && (
                                            <div
                                                aria-live="polite"
                                                className="max-md:flex max-md:w-full max-md:flex-wrap max-md:items-center max-md:justify-between max-md:gap-2"
                                            >
                                                <p className="text-muted-foreground text-xs">
                                                    {count
                                                        ? `${monthCount(count)} · Hasta ${formatDay(selected[count - 1].end_date)}`
                                                        : 'Sin meses seleccionados'}
                                                </p>
                                                <p className="num text-xl font-bold">{money(subtotal)}</p>
                                            </div>
                                        )}
                                        <div className="flex flex-wrap gap-2 max-md:w-full max-md:flex-col-reverse">
                                            <Button variant="outline" disabled={!cashRegister} onClick={() => setPaying('other')}>
                                                Abonar capital o adelantar
                                            </Button>
                                            {limit > 0 && (
                                                <Button
                                                    variant="success"
                                                    disabled={!cashRegister || subtotal <= 0}
                                                    onClick={() => setPaying('interest')}
                                                >
                                                    <Banknote /> Cobrar interés
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </Panel>
                        )}

                        <Panel className={showItems ? 'overflow-hidden' : 'hidden'}>
                            <PanelHeader title="Prendas" description={`${items.length} en este empeño`} />
                            <div className="divide-y">
                                {items.map((item) => (
                                    <div
                                        key={item.id}
                                        className="max-md:wrap-anywhere flex gap-4 p-4 max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)] max-md:gap-3"
                                    >
                                        {item.photo ? (
                                            <a
                                                href={imageUrl(item.full_photo ?? item.photo) ?? '#'}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="shrink-0"
                                            >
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
                                            <PawnItemDetails item={item} />
                                            {item.features && Object.keys(item.features).length > 0 && (
                                                <p className="text-muted-foreground mt-1 text-xs">
                                                    {Object.entries(item.features)
                                                        .map(([key, value]) => `${key}: ${value}`)
                                                        .join(' · ')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="shrink-0 text-right max-md:col-start-2 max-md:text-left">
                                            <p className="num font-semibold">{money(item.appraised_value)}</p>
                                            {item.loan_amount !== null && (
                                                <p className="text-muted-foreground num text-xs">
                                                    {isPending ? 'Propuesto' : 'Prestado'} {money(item.loan_amount)}
                                                </p>
                                            )}
                                            {item.monthly_interest_rate !== null && (
                                                <p className="text-muted-foreground num text-xs">{toNumber(item.monthly_interest_rate)}% mensual</p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Panel>

                        {history.length > 0 && (
                            <Panel className={showPayments ? 'overflow-hidden' : 'hidden'}>
                                <PanelHeader title={isActive ? 'Intereses pagados' : 'Historial de intereses'} />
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
                                        {history.map((period) => (
                                            <tr key={period.period_number}>
                                                <Td>{period.period_number}</Td>
                                                <Td className="whitespace-nowrap">
                                                    {formatDay(period.start_date)} – {formatDay(period.end_date)}
                                                </Td>
                                                <Td align="right">{money(period.principal_balance)}</Td>
                                                <Td align="right">{toNumber(period.interest_rate)}%</Td>
                                                <Td align="right" className="font-semibold">
                                                    <RowActions>
                                                        {money(period.interest_amount)}
                                                        <PawnInterestAdjustment period={period} pawnCode={pawn.code} />
                                                    </RowActions>
                                                </Td>
                                                <Td>
                                                    <ToneBadge tone={period.receipt ? 'green' : isActive ? 'amber' : 'slate'}>
                                                        {toNumber(period.interest_amount) === 0 && toNumber(period.original_amount) > 0
                                                            ? 'Condonado'
                                                            : period.receipt
                                                              ? 'Pagado'
                                                              : isActive
                                                                ? 'Pendiente'
                                                                : 'Sin cobro'}
                                                    </ToneBadge>
                                                </Td>
                                                <Td>
                                                    <span className="font-mono">{period.receipt ?? '—'}</span>
                                                    {period.paid_at && (
                                                        <p className="text-muted-foreground text-xs">{formatDateTime(period.paid_at)}</p>
                                                    )}
                                                </Td>
                                            </tr>
                                        ))}
                                    </DataTable>
                                </div>
                            </Panel>
                        )}

                        {!isPending && (
                            <Panel className={showPayments ? 'overflow-hidden' : 'hidden'}>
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
                        )}
                    </div>
                </div>
            </div>

            {canCollect && paying && (
                <PawnPayDialog
                    key={pawn.code}
                    mode={paying}
                    pending={pending}
                    count={count}
                    onClose={() => setPaying(null)}
                    pawn={pawn}
                    statement={statement}
                />
            )}
        </AdminLayout>
    );
}

function MobilePawnSummary({ pawn, statement }: Pick<Props, 'pawn' | 'statement'>) {
    const imageUrl = useStorageUrl();
    return (
        <div className="text-foreground pt-2">
            <Link href={route('admin.customers.show', pawn.customer.code)} className="flex items-center gap-2.5">
                <CustomerAvatar name={pawn.customer.full_name} src={imageUrl(pawn.customer.photo_thumb)} className="size-10" />
                <div className="min-w-0">
                    <p className="wrap-anywhere text-base font-semibold">{pawn.customer.full_name}</p>
                    <p className="text-muted-foreground wrap-anywhere line-clamp-2 text-sm">{pawn.items_summary}</p>
                </div>
            </Link>
            <dl className="mt-3 grid grid-cols-2 gap-2 border-y py-3">
                <div>
                    <dt className="text-muted-foreground">Capital pendiente</dt>
                    <dd className="num wrap-anywhere text-base font-semibold">{money(pawn.principal_balance)}</dd>
                </div>
                <div className="text-right">
                    <dt className="text-muted-foreground">Interés pendiente</dt>
                    <dd className="num wrap-anywhere text-base font-semibold">{money(statement.interest_due)}</dd>
                </div>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-1">
                    <dt className="text-sm font-medium">Para rescatar hoy</dt>
                    <dd className="num wrap-anywhere text-xl font-bold text-emerald-700 dark:text-emerald-400">
                        {money(statement.redemption_amount)}
                    </dd>
                </div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-1 pt-2">
                <span className="flex items-center gap-1.5">
                    <CalendarClock className="size-4" /> Límite · {formatDay(pawn.due_date)}
                </span>
                {statement.days_overdue > 0 && (
                    <span className="text-destructive font-medium">
                        Venció hace {statement.days_overdue} {statement.days_overdue === 1 ? 'día' : 'días'}
                    </span>
                )}
            </div>
            {statement.days_overdue > 0 && (
                <p className="text-muted-foreground mt-1">Para inventario desde el {formatDay(statement.forfeitable_on)}</p>
            )}
        </div>
    );
}

function PawnItemDetails({ item }: { item: PawnItemRow }) {
    return (
        <p className="text-muted-foreground text-xs">
            {item.category}
            {item.weight_grams && ` · ${toNumber(item.weight_grams)} g`}
            {item.karat && ` · ${item.karat} K`}
            {item.silver_purity && ` · plata ${item.silver_purity}`}
        </p>
    );
}

function InventoryTransferDialog({ pawn, items, contractUrl }: Pick<Props, 'pawn' | 'items'> & { contractUrl: string | null }) {
    const [open, setOpen] = useState(false);
    const can = useCan();
    const canSetPrices = can('inventario.editar');
    const suggestedPrices = Object.fromEntries(items.map((item) => [item.id, String(item.suggested_sale_price)]));
    const { data, setData, post, processing, errors, clearErrors, transform } = useForm({ sale_prices: suggestedPrices });
    const imageUrl = useStorageUrl();
    const single = items.length === 1 && items[0].quantity === 1;
    const salePrices = canSetPrices ? data.sale_prices : suggestedPrices;
    const invalid = !items.length || items.some((item) => !salePrices[item.id]);
    const total = sumMoney(Object.values(salePrices));
    const margin = sumMoney([total, -toNumber(pawn.principal_balance)]);

    const changeOpen = (value: boolean) => {
        if (processing) return;
        if (value) {
            setData('sale_prices', suggestedPrices);
            clearErrors();
        }
        setOpen(value);
    };

    const transfer = () => {
        if (processing || invalid) return;
        transform(() => (canSetPrices ? { sale_prices: salePrices } : {}));
        post(route('admin.pawns.forfeit', pawn.code), { preserveScroll: true, onSuccess: () => setOpen(false) });
    };

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogTrigger asChild>
                <Button variant="outline">
                    <PackagePlus /> <span className="md:hidden">A inventario</span>
                    <span className="hidden md:inline">Pasar a inventario</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="pawn-dialog bg-card max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl gap-0 overflow-y-auto rounded-xl p-0">
                <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b py-4 pr-10 pl-5 text-left">
                    <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                        <PackagePlus className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 space-y-1">
                        <DialogTitle className="leading-tight">Pasar a inventario</DialogTitle>
                        <DialogDescription className="wrap-anywhere text-[13px]">
                            Empeño <span className="font-mono">{pawn.number}</span> · {pawn.customer.full_name}
                        </DialogDescription>
                    </div>
                </DialogHeader>

                <div className="min-w-0 space-y-4 p-5">
                    <ErrorsAlert keys={['pawn']} />
                    <InputError message={errors.sale_prices} />
                    <section>
                        <h3 className="text-muted-foreground text-xs font-medium">{single ? 'Prenda en custodia' : 'Prendas en custodia'}</h3>
                        <ul className="divide-y">
                            {items.map((item) => (
                                <li key={item.id} className="grid items-center gap-3 py-3 last:pb-0 sm:grid-cols-[1fr_11rem]">
                                    <div className="flex min-w-0 items-center gap-3">
                                        {item.photo ? (
                                            <img src={imageUrl(item.photo) ?? ''} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                                        ) : (
                                            <span className="bg-muted text-muted-foreground flex size-12 shrink-0 items-center justify-center rounded-lg">
                                                <PackageOpen className="size-6" aria-hidden="true" />
                                            </span>
                                        )}
                                        <div className="wrap-anywhere min-w-0">
                                            <p className="text-sm font-semibold">
                                                {item.quantity > 1 && `${item.quantity} × `}
                                                {item.description}
                                            </p>
                                            <PawnItemDetails item={item} />
                                            <p className="text-muted-foreground num mt-1 text-xs">Avalúo {money(item.appraised_value)}</p>
                                        </div>
                                    </div>
                                    {canSetPrices && (
                                        <SalePriceField
                                            id={`price-${item.id}`}
                                            label={item.quantity > 1 ? 'Precio del lote' : 'Precio de venta'}
                                            error={(errors as Record<string, string>)[`sale_prices.${item.id}`]}
                                            disabled={processing}
                                            value={salePrices[item.id] ?? ''}
                                            onChange={(price) => {
                                                setData('sale_prices', { ...data.sale_prices, [item.id]: price });
                                                clearErrors();
                                            }}
                                        />
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>

                    <dl className="bg-muted/60 wrap-anywhere grid grid-cols-2 rounded-lg border" aria-live="polite">
                        <div className="p-3 sm:px-4">
                            <dt className="text-muted-foreground text-xs">Costo en inventario</dt>
                            <dd className="num mt-1 font-semibold sm:text-lg">{money(pawn.principal_balance)}</dd>
                            <dd className="text-muted-foreground text-xs">Capital pendiente</dd>
                        </div>
                        <div className="border-l p-3 sm:px-4">
                            <dt className="text-muted-foreground text-xs">{canSetPrices ? 'Venta prevista' : 'Precio de venta'}</dt>
                            <dd className="num mt-1 font-semibold sm:text-lg">{invalid ? '—' : money(total)}</dd>
                            <dd className="text-muted-foreground text-xs">{canSetPrices ? 'Sin descuentos' : 'Según avalúo'}</dd>
                        </div>
                        <div className="col-span-2 flex flex-wrap items-center justify-between gap-1 border-t px-3 py-2.5 text-sm sm:px-4">
                            <dt>{!invalid && margin < 0 ? 'Pérdida bruta estimada' : 'Ganancia bruta estimada'}</dt>
                            <dd
                                className={
                                    invalid
                                        ? 'text-muted-foreground'
                                        : margin < 0
                                          ? 'num font-semibold text-rose-700 dark:text-rose-400'
                                          : 'num font-semibold text-emerald-700 dark:text-emerald-400'
                                }
                            >
                                {invalid ? '—' : money(Math.abs(margin))}
                            </dd>
                        </div>
                    </dl>

                    <p className="text-sm">
                        {single ? 'La prenda quedará disponible para la venta.' : 'Todas las prendas quedarán disponibles para la venta.'} No se
                        registrará ningún cobro en caja.
                    </p>
                    <div className="flex gap-2.5 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <div className="space-y-1">
                            <p className="font-semibold">Esta acción no se puede deshacer.</p>
                            <p>Se cerrará el empeño y el cliente ya no podrá rescatar {single ? 'la prenda' : 'las prendas'}.</p>
                        </div>
                    </div>
                </div>

                <DialogFooter className="bg-muted/30 flex-row flex-wrap items-center justify-end gap-2 border-t px-5 py-4 sm:space-x-0">
                    {contractUrl && (
                        <a
                            href={contractUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted-foreground hover:text-foreground mr-auto flex items-center gap-1.5 text-[13px] font-medium hover:underline max-sm:w-full max-sm:pb-1"
                        >
                            <FileText className="size-4" /> Revisar contrato
                        </a>
                    )}
                    <Button variant="outline" onClick={() => setOpen(false)} disabled={processing}>
                        Cancelar
                    </Button>
                    <Button variant="destructive" onClick={transfer} disabled={processing || invalid}>
                        {processing ? <LoaderCircle className="animate-spin" /> : <PackagePlus />}
                        {processing ? 'Pasando a inventario…' : 'Pasar a inventario'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Cobro del empeño: interés (renueva), amortización (interés al día + capital) o rescate (todo). */
function PawnPayDialog({
    mode,
    pending,
    count,
    onClose,
    pawn,
    statement,
}: Pick<Props, 'pawn' | 'statement'> & { mode: PaymentMode; pending: InterestPeriod[]; count: number; onClose: () => void }) {
    const titleRef = useRef<HTMLHeadingElement>(null);
    const monthly = toNumber(statement.monthly_interest);
    const balance = toNumber(pawn.principal_balance);
    const redeem = mode === 'redeem';
    const other = mode === 'other';
    const { data, setData, post, transform, processing, errors } = useForm({
        months: String(redeem ? statement.redemption_months : other ? Math.min(statement.months_due, statement.payment_month_limit) : count),
        principal_amount: redeem ? pawn.principal_balance : '0',
        expected_coverage: pawn.interest_paid_until,
        expected_balance: pawn.principal_balance,
        notes: '',
        ...EMPTY_PAYMENT,
    });
    const months = Number(data.months);
    const periods = pending.slice(0, months);
    const interest = sumMoney([...periods.map((period) => period.interest_amount), Math.max(0, months - pending.length) * monthly]);
    const total = sumMoney([interest, data.principal_amount]);
    const returning = toNumber(data.principal_amount) === balance;
    const stale = data.expected_coverage !== pawn.interest_paid_until || data.expected_balance !== pawn.principal_balance;
    const invalid =
        stale ||
        (toNumber(data.principal_amount) > 0 && months < (returning ? statement.redemption_months : statement.months_due)) ||
        (returning && months !== statement.redemption_months);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (invalid || processing) return;
        transform((values) => ({ ...values, expected_interest: interest.toFixed(2) }));
        post(route('admin.pawns.pay', pawn.code), { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open onOpenChange={(value) => !value && !processing && onClose()}>
            <DialogContent
                className="pawn-dialog max-h-[92dvh] overflow-y-auto sm:max-w-md"
                onOpenAutoFocus={(event) => {
                    if (window.matchMedia('(max-width: 767px)').matches && titleRef.current) {
                        event.preventDefault();
                        titleRef.current.focus();
                    }
                }}
            >
                <form onSubmit={submit} className="grid min-w-0 grid-cols-1 gap-4">
                    <DialogHeader className="max-md:wrap-anywhere max-md:pr-6 max-md:text-left">
                        <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
                            {redeem ? 'Rescate total' : other ? 'Abono o adelanto' : 'Cobrar interés'} · {pawn.number}
                        </DialogTitle>
                        <DialogDescription>
                            {pawn.customer.full_name} · {pawn.items_summary}
                        </DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['pawn', 'cash_register', 'expected_balance', 'expected_coverage']} />
                    {other && (
                        <div className="grid grid-cols-2 gap-4">
                            <Field label="Meses de interés" required error={errors.months}>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    max={statement.payment_month_limit}
                                    value={data.months}
                                    onChange={(e) => setData('months', e.target.value)}
                                    className="num"
                                />
                            </Field>
                            <Field label="Capital (Bs)" error={errors.principal_amount} hint={`Pendiente ${money(balance)}`}>
                                <Input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    max={balance}
                                    step="0.01"
                                    value={data.principal_amount}
                                    onChange={(e) => setData('principal_amount', e.target.value)}
                                    className="num"
                                />
                            </Field>
                        </div>
                    )}
                    <div className="grid gap-2 rounded-lg border p-3 text-sm">
                        {periods.length > 0 && (
                            <p className="text-muted-foreground text-xs">
                                {formatDay(periods[0].start_date)} – {formatDay(periods[periods.length - 1].end_date)}
                            </p>
                        )}
                        <div className="flex justify-between">
                            <span>Interés · {monthCount(months)}</span>
                            <strong>{money(interest)}</strong>
                        </div>
                        <div className="flex justify-between">
                            <span>Capital</span>
                            <strong>{money(data.principal_amount)}</strong>
                        </div>
                        <p className="text-muted-foreground border-t pt-2">
                            {returning
                                ? 'Al confirmar se cierra el empeño y se devuelven todas las prendas.'
                                : `Las prendas quedan en custodia. Saldo de capital: ${money(balance - toNumber(data.principal_amount))}.`}
                        </p>
                    </div>
                    {invalid && (
                        <p role="alert" className="text-destructive text-sm">
                            {stale
                                ? 'El saldo cambió. Cerrá y revisá la ficha.'
                                : returning
                                  ? `Para rescatar, indicá exactamente ${monthCount(statement.redemption_months)} de interés.`
                                  : `Para abonar capital cubrí primero ${monthCount(statement.months_due)} de interés.`}
                        </p>
                    )}
                    {!other && <ErrorsAlert keys={['months', 'principal_amount']} />}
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

                    <DialogFooter className="max-sm:bg-background gap-2 max-sm:sticky max-sm:-bottom-4 max-sm:py-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            variant="success"
                            disabled={invalid || processing || total <= 0 || paymentProblem(data, total) !== null}
                        >
                            {processing && <LoaderCircle className="animate-spin" />}
                            {returning ? 'Confirmar rescate' : 'Cobrar'} · {money(total)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
