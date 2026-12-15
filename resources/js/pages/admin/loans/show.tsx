import { ConfirmDialog, ReasonDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, Detail, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { PageHeader } from '@/components/admin/common/page-header';
import { PointsMap } from '@/components/admin/common/points-map';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { Segmented } from '@/components/admin/common/segmented';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { InstallmentsTable } from '@/components/admin/lending/installments-table';
import { LoanAttachments } from '@/components/admin/lending/loan-attachments';
import { paymentMarkers, placeMarkers } from '@/components/admin/lending/map-helpers';
import { PayLoanDialog } from '@/components/admin/lending/pay-loan-dialog';
import { ProgressBar } from '@/components/admin/lending/progress-bar';
import { RouteTag } from '@/components/admin/lending/route-tag';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime, formatDay } from '@/lib/format';
import { distance, money, moneyShort, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import {
    type Installment,
    type LoanAttachmentRow,
    type LoanDetail,
    type LoanPaymentRow,
    type LoanSummary,
    type MapPoint,
    type OpenCashRegister,
    type Option,
    type VisitRow,
} from '@/types/admin/lending';
import { Head, Link, router } from '@inertiajs/react';
import { AlertTriangle, Ban, Banknote, CalendarClock, Check, HandCoins, MessageCircle, Phone, Printer, Send, Wallet, X } from 'lucide-react';
import { useMemo, useState } from 'react';

/*
 * PÁGINA: Ficha del préstamo  (ruta /admin/loans/{code}, permiso prestamos.ver)
 * Props: LoanController@show. Acciones según estado y permisos: aprobar, rechazar, desembolsar, cobrar, anular.
 */

interface Props {
    loan: LoanDetail;
    summary: LoanSummary;
    installments: Installment[];
    payments: LoanPaymentRow[];
    visits: VisitRow[];
    attachments: LoanAttachmentRow[];
    mapPoints: MapPoint[];
    cashRegister: OpenCashRegister;
    paymentMethods: Option[];
    geofence: number;
    googleMapsKey: string | null;
}

type Tab = 'schedule' | 'payments' | 'visits' | 'map';

export default function LoanShow({
    loan,
    summary,
    installments,
    payments,
    visits,
    attachments,
    mapPoints,
    cashRegister,
    paymentMethods,
    geofence,
    googleMapsKey,
}: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const [tab, setTab] = useState<Tab>('schedule');
    const [paying, setPaying] = useState(false);
    const [approving, setApproving] = useState(false);
    const [disbursing, setDisbursing] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [voiding, setVoiding] = useState<LoanPaymentRow | null>(null);

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Préstamos', href: '/admin/loans' },
        { title: loan.number, href: route('admin.loans.show', loan.code) },
    ];

    const markers = useMemo(() => [...placeMarkers(mapPoints), ...paymentMarkers(payments, geofence)], [mapPoints, payments, geofence]);

    const isActive = loan.status === 'active';
    const canPay = isActive && can('prestamos.cobrar');
    const phone = loan.customer.phone ? `${loan.customer.phone_country_code ?? ''}${loan.customer.phone}`.replace(/\D/g, '') : null;

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={`Préstamo ${loan.number}`} />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={HandCoins}
                    title={
                        <span className="flex flex-wrap items-center gap-3">
                            Préstamo <span className="font-mono">{loan.number}</span>
                            <ToneBadge tone={loan.status_tone} dot>
                                {loan.status_label}
                            </ToneBadge>
                            {summary.days_late > 0 && isActive && <ToneBadge tone="red">{summary.days_late} días de mora</ToneBadge>}
                        </span>
                    }
                    description={`${loan.product} · ${money(loan.principal)} en ${loan.installments_label} de ${money(loan.installment_amount)}`}
                    actions={
                        <>
                            {loan.status === 'requested' && can('prestamos.aprobar') && (
                                <>
                                    <Button variant="eliminar" onClick={() => setRejecting(true)}>
                                        <X /> Rechazar
                                    </Button>
                                    <Button variant="success" onClick={() => setApproving(true)}>
                                        <Check /> Aprobar
                                    </Button>
                                </>
                            )}
                            {loan.status === 'approved' && can('prestamos.desembolsar') && (
                                <Button className="btn-brand" onClick={() => setDisbursing(true)} disabled={!cashRegister}>
                                    <Send /> Desembolsar
                                </Button>
                            )}
                            {['requested', 'approved'].includes(loan.status) && can('prestamos.anular') && (
                                <Button variant="outline" onClick={() => setCancelling(true)}>
                                    <Ban /> Anular
                                </Button>
                            )}
                            {canPay && (
                                <Button variant="success" onClick={() => setPaying(true)}>
                                    <Banknote /> Cobrar
                                </Button>
                            )}
                        </>
                    }
                />

                <ErrorsAlert />
                {loan.status === 'approved' && !cashRegister && can('prestamos.desembolsar') && <NoCashRegisterNotice action="desembolsar" />}
                {loan.rejection_reason && <Notice tone="slate">Rechazado: {loan.rejection_reason}</Notice>}
                {loan.cancel_reason && <Notice tone="slate">Anulado: {loan.cancel_reason}</Notice>}

                {['active', 'paid'].includes(loan.status) && (
                    <StatGrid>
                        <StatCard
                            icon={Wallet}
                            label="Saldo de cuotas"
                            value={moneyShort(summary.balance)}
                            hint={<ProgressBar value={summary.progress} />}
                        />
                        <StatCard
                            icon={CalendarClock}
                            label="Para estar al día"
                            value={moneyShort(summary.due_today)}
                            hint={summary.next_due_date ? `Próxima cuota: ${formatDay(summary.next_due_date)}` : 'Sin cuotas pendientes'}
                            tone="amber"
                        />
                        <StatCard
                            icon={AlertTriangle}
                            label="Cuotas vencidas"
                            value={summary.overdue_installments}
                            hint={summary.overdue_installments > 0 ? `${money(summary.overdue_amount)} atrasado` : 'Al día'}
                            tone="red"
                            colorValue={summary.overdue_installments > 0}
                        />
                        <StatCard
                            icon={Banknote}
                            label="Mora pendiente"
                            value={moneyShort(summary.late_fee_pending)}
                            hint={`Pagado de mora: ${money(loan.late_fee_paid)}`}
                            tone="red"
                            colorValue={toNumber(summary.late_fee_pending) > 0}
                        />
                    </StatGrid>
                )}

                <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel>
                            <div className="flex items-center gap-3 p-4">
                                <CustomerAvatar
                                    name={loan.customer.full_name}
                                    src={imageUrl(loan.customer.photo_thumb)}
                                    fullSrc={imageUrl(loan.customer.photo)}
                                    className="size-14"
                                />
                                <div className="min-w-0">
                                    <Link href={route('admin.customers.show', loan.customer.code)} className="font-semibold hover:underline">
                                        {loan.customer.full_name}
                                    </Link>
                                    <p className="text-muted-foreground text-xs">CI {loan.customer.document}</p>
                                    {loan.customer.full_phone && <p className="text-muted-foreground text-xs">{loan.customer.full_phone}</p>}
                                </div>
                            </div>
                            {phone && (
                                <div className="grid grid-cols-2 gap-2 px-4 pb-5">
                                    <Button variant="outline" asChild>
                                        <a href={`tel:+${phone}`}>
                                            <Phone /> Llamar
                                        </a>
                                    </Button>
                                    <Button variant="outline" asChild>
                                        <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">
                                            <MessageCircle /> WhatsApp
                                        </a>
                                    </Button>
                                </div>
                            )}
                            {loan.guarantor && (
                                <div className="border-t px-4 py-3 text-sm">
                                    <p className="text-muted-foreground text-xs">Garante</p>
                                    <Link href={route('admin.customers.show', loan.guarantor.code)} className="font-medium hover:underline">
                                        {loan.guarantor.full_name}
                                    </Link>{' '}
                                    <span className="text-muted-foreground text-xs">CI {loan.guarantor.document}</span>
                                </div>
                            )}
                        </Panel>

                        <Panel>
                            <PanelHeader title="Condiciones" />
                            <div className="grid grid-cols-2 gap-4 p-4">
                                <Detail label="Monto prestado">{money(loan.principal)}</Detail>
                                <Detail label="Interés">
                                    {toNumber(loan.interest_rate)}% · {money(loan.interest_amount)}
                                </Detail>
                                <Detail label="Total a pagar">{money(loan.total_amount)}</Detail>
                                <Detail label="Pagado">{money(loan.paid_amount)}</Detail>
                                <Detail label="Frecuencia">
                                    {loan.frequency_label} · {loan.collection_days_label}
                                </Detail>
                                <Detail label="Cuota">{money(loan.installment_amount)}</Detail>
                                {loan.loan_date && <Detail label="Fecha del préstamo">{formatDay(loan.loan_date)}</Detail>}
                                <Detail label="Mora">
                                    {loan.late_fee_type === 'none'
                                        ? 'Sin mora'
                                        : `${loan.late_fee_type === 'fixed' ? `${money(loan.late_fee_value)}/día` : `${toNumber(loan.late_fee_value)}%/día`} · gracia ${loan.grace_days} d`}
                                </Detail>
                                <Detail label="Ruta">{loan.route ? <RouteTag name={loan.route.name} color={loan.route.color} /> : '—'}</Detail>
                                <Detail label="Cobrador">{loan.collector ?? '—'}</Detail>
                                <Detail label="Vencimientos">
                                    {loan.first_due_date ? `${formatDay(loan.first_due_date)} → ${formatDay(loan.last_due_date)}` : '—'}
                                </Detail>
                                {loan.previous_loan && (
                                    <Detail label="Renueva a">
                                        <Link
                                            href={route('admin.loans.show', loan.previous_loan.code)}
                                            className="text-primary font-mono hover:underline"
                                        >
                                            {loan.previous_loan.number}
                                        </Link>
                                    </Detail>
                                )}
                            </div>
                            <div className="text-muted-foreground space-y-1 border-t px-4 py-3 text-xs">
                                <p>
                                    Solicitado {formatDateTime(loan.created_at)} por {loan.registered_by ?? '—'}
                                </p>
                                {loan.approved_at && (
                                    <p>
                                        Aprobado {formatDateTime(loan.approved_at)} por {loan.approved_by ?? '—'}
                                    </p>
                                )}
                                {loan.disbursed_at && (
                                    <p>
                                        Desembolsado {formatDateTime(loan.disbursed_at)} por {loan.disbursed_by ?? '—'}
                                    </p>
                                )}
                                {loan.paid_at && <p>Cancelado por completo {formatDateTime(loan.paid_at)}</p>}
                            </div>
                            {loan.notes && <p className="border-t px-4 py-3 text-sm whitespace-pre-line">{loan.notes}</p>}
                        </Panel>

                        <LoanAttachments loanCode={loan.code} attachments={attachments} canManage={can('prestamos.crear')} />
                    </div>

                    <Panel className="overflow-hidden">
                        <Segmented
                            value={tab}
                            onChange={setTab}
                            options={[
                                { id: 'schedule', name: 'Cronograma', count: installments.length },
                                { id: 'payments', name: 'Cobros', count: payments.length },
                                { id: 'visits', name: 'Visitas', count: visits.length },
                                { id: 'map', name: 'Mapa' },
                            ]}
                        />

                        {tab === 'schedule' &&
                            (installments.length > 0 ? (
                                <InstallmentsTable installments={installments} />
                            ) : (
                                <p className="text-muted-foreground p-10 text-center text-sm">El cronograma se genera al desembolsar.</p>
                            ))}

                        {tab === 'payments' && (
                            <DataTable
                                head={
                                    <>
                                        <Th>Recibo</Th>
                                        <Th>Fecha</Th>
                                        <Th align="right">Monto</Th>
                                        <Th className="hidden md:table-cell">Detalle</Th>
                                        <Th>Cobró</Th>
                                        <Th align="right">Acciones</Th>
                                    </>
                                }
                            >
                                {payments.map((payment) => (
                                    <tr key={payment.code} className={cn(payment.voided_at && 'opacity-60')}>
                                        <Td>
                                            <span className={cn('font-mono font-medium', payment.voided_at && 'line-through')}>{payment.number}</span>
                                            {payment.voided_at && <p className="text-xs text-rose-600">Anulado: {payment.void_reason}</p>}
                                        </Td>
                                        <Td className="whitespace-nowrap">{formatDateTime(payment.paid_at)}</Td>
                                        <Td align="right" className="font-semibold">
                                            {money(payment.amount)}
                                        </Td>
                                        <Td className="text-muted-foreground hidden text-xs md:table-cell">
                                            Cuotas {money(payment.applied_installments)}
                                            {toNumber(payment.applied_late_fees) > 0 && ` · mora ${money(payment.applied_late_fees)}`}
                                            <br />
                                            {payment.method_label}
                                        </Td>
                                        <Td>
                                            <p>{payment.collector ?? '—'}</p>
                                            <p className="text-muted-foreground text-xs">
                                                {payment.channel === 'field'
                                                    ? `Calle · a ${distance(payment.distance_meters)}`
                                                    : payment.channel === 'office'
                                                      ? 'Oficina'
                                                      : 'Renovación'}
                                                {payment.channel === 'field' && !payment.settled && !payment.voided_at && ' · por rendir'}
                                            </p>
                                        </Td>
                                        <Td>
                                            <RowActions>
                                                <ActionButton
                                                    icon={Printer}
                                                    label="Imprimir recibo"
                                                    onClick={() => window.open(route('admin.loans.receipt', [loan.code, payment.code]), '_blank')}
                                                />
                                                {can('prestamos.anular') && !payment.voided_at && payment.channel !== 'renewal' && (
                                                    <ActionButton icon={Ban} label="Anular cobro" tone="danger" onClick={() => setVoiding(payment)} />
                                                )}
                                            </RowActions>
                                        </Td>
                                    </tr>
                                ))}
                                {payments.length === 0 && <EmptyRow colSpan={6} text="Todavía no hay cobros." />}
                            </DataTable>
                        )}

                        {tab === 'visits' && (
                            <div className="divide-y">
                                {visits.map((visit, i) => (
                                    <div key={i} className="flex gap-3 px-4 py-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <ToneBadge tone={visit.result_tone} dot>
                                                    {visit.result_label}
                                                </ToneBadge>
                                                <span className="text-muted-foreground text-xs">
                                                    {formatDateTime(visit.visited_at)} · {visit.collector} · a {distance(visit.distance_meters)}
                                                </span>
                                            </div>
                                            {visit.promise_date && (
                                                <p className="mt-1 text-sm">
                                                    Promete pagar {visit.promise_amount ? money(visit.promise_amount) : ''} el{' '}
                                                    {formatDay(visit.promise_date)}
                                                </p>
                                            )}
                                            {visit.notes && <p className="text-muted-foreground mt-1 text-sm">{visit.notes}</p>}
                                        </div>
                                        {visit.photo && (
                                            <a href={imageUrl(visit.photo) ?? '#'} target="_blank" rel="noreferrer">
                                                <img
                                                    src={imageUrl(visit.photo) ?? ''}
                                                    alt="Foto de la visita"
                                                    className="size-14 rounded-md object-cover"
                                                />
                                            </a>
                                        )}
                                    </div>
                                ))}
                                {visits.length === 0 && (
                                    <p className="text-muted-foreground p-10 text-center text-sm">El cobrador todavía no registró visitas.</p>
                                )}
                            </div>
                        )}

                        {tab === 'map' && (
                            <div className="p-4">
                                <PointsMap apiKey={googleMapsKey} markers={markers} className="h-[440px] w-full" />
                                <p className="text-muted-foreground mt-2 text-xs">
                                    D domicilio · N negocio · $ cobros (rojo = a más de {geofence} m del cliente).
                                </p>
                            </div>
                        )}
                    </Panel>
                </div>
            </div>

            {canPay && (
                <PayLoanDialog
                    open={paying}
                    onClose={() => setPaying(false)}
                    url={route('admin.loans.pay', loan.code)}
                    summary={summary}
                    installmentAmount={loan.installment_amount}
                    methods={paymentMethods}
                />
            )}

            <ConfirmDialog
                open={approving}
                onClose={() => setApproving(false)}
                title={`¿Aprobar el préstamo ${loan.number}?`}
                description={`${loan.customer?.full_name} recibirá ${money(loan.principal)}. Después se podrá desembolsar desde caja.`}
                confirmLabel="Aprobar"
                onConfirm={(done) => router.post(route('admin.loans.approve', loan.code), {}, { preserveScroll: true, onFinish: done })}
            />
            <ConfirmDialog
                open={disbursing}
                onClose={() => setDisbursing(false)}
                title={`¿Desembolsar ${money(loan.principal)}?`}
                description={`Sale de tu caja ${cashRegister?.number ?? ''}. Se genera el cronograma desde hoy${loan.previous_loan ? ' y se cancela el préstamo anterior con este dinero' : ''}.`}
                confirmLabel="Desembolsar"
                onConfirm={(done) => router.post(route('admin.loans.disburse', loan.code), {}, { preserveScroll: true, onFinish: done })}
            />
            <ReasonDialog
                open={rejecting}
                onClose={() => setRejecting(false)}
                title={`Rechazar ${loan.number}`}
                url={route('admin.loans.reject', loan.code)}
                confirmLabel="Rechazar"
            />
            <ReasonDialog
                open={cancelling}
                onClose={() => setCancelling(false)}
                title={`Anular ${loan.number}`}
                url={route('admin.loans.cancel', loan.code)}
            />
            <ReasonDialog
                open={voiding !== null}
                onClose={() => setVoiding(null)}
                title={`Anular cobro ${voiding?.number ?? ''}`}
                description={`Se devuelven ${money(voiding?.amount)} a las cuotas y a la mora. Si fue en efectivo en oficina, sale de tu caja.`}
                url={voiding ? route('admin.loans.payments.void', [loan.code, voiding.code]) : ''}
            />
        </AdminLayout>
    );
}

function Notice({ tone, children }: { tone: 'slate'; children: React.ReactNode }) {
    return <div className={cn('rounded-lg border p-3 text-sm', tone === 'slate' && 'bg-muted/50')}>{children}</div>;
}
