import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { DetailAction, RowActions, ViewLink } from '@/components/admin/common/row-actions';
import { UserAvatar } from '@/components/admin/common/user-badges';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime } from '@/lib/format';
import { distance, money, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type OpenCashRegister } from '@/types/admin/lending';
import { Head, Link, useForm } from '@inertiajs/react';
import { ChevronDown, HandCoins, LoaderCircle, Wallet } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Rendiciones de cobradores  (ruta /admin/settlements, permiso rendiciones.ver)
 * Props: SettlementController@index. El cobrador entrega el efectivo cobrado en la calle y entra a la caja de quien recibe.
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Caja', href: '/admin/cash' },
    { title: 'Rendiciones', href: '/admin/settlements' },
];

interface PendingGroup {
    collector_id: number;
    collector: string | null;
    payments_count: number;
    expected_cash: string;
    non_cash: string;
    first_at: string;
    payments: {
        number: string;
        loan: string;
        loan_code: string;
        customer: string;
        amount: string;
        method_label: string;
        paid_at: string;
        distance_meters: number | null;
    }[];
}

interface SettlementRow {
    code: string;
    number: string;
    payments_count: number;
    expected_cash: string;
    non_cash_amount: string;
    delivered_cash: string;
    difference: string;
    settled_at: string;
    notes: string | null;
    collector: string | null;
    cash_register: string | null;
    received_by: string | null;
}

interface Props {
    pending: PendingGroup[];
    history: Paginated<SettlementRow>;
    cashRegister: OpenCashRegister;
}

export default function SettlementsIndex({ pending, history, cashRegister }: Props) {
    const can = useCan();
    const [open, setOpen] = useState<number | null>(null);
    const [receiving, setReceiving] = useState<PendingGroup | null>(null);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Rendiciones" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader icon={HandCoins} title="Rendiciones" description="Recibe en caja el efectivo que los cobradores cobraron en la calle." />

                <ErrorsAlert keys={['cash_register', 'collector_id']} />
                {!cashRegister && can('rendiciones.crear') && <NoCashRegisterNotice action="recibir rendiciones" />}

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {pending.map((group) => (
                        <Panel key={group.collector_id}>
                            <div className="flex items-center gap-3 p-4">
                                <UserAvatar name={group.collector ?? '?'} className="size-11" />
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold">{group.collector}</p>
                                    <p className="text-muted-foreground text-xs">
                                        {group.payments_count} cobro(s) desde {formatDateTime(group.first_at)}
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-px border-y bg-[var(--border)]">
                                <div className="bg-card px-4 py-3">
                                    <p className="text-muted-foreground text-xs">Efectivo a entregar</p>
                                    <p className="font-display num text-xl font-bold">{money(group.expected_cash)}</p>
                                </div>
                                <div className="bg-card px-4 py-3">
                                    <p className="text-muted-foreground text-xs">QR / transferencia</p>
                                    <p className="num text-sm font-semibold">{money(group.non_cash)}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOpen(open === group.collector_id ? null : group.collector_id)}
                                className="text-muted-foreground hover:text-foreground flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium"
                            >
                                Ver cobros <ChevronDown className={cn('size-4 transition-transform', open === group.collector_id && 'rotate-180')} />
                            </button>
                            {open === group.collector_id && (
                                <div className="max-h-72 divide-y overflow-auto border-t">
                                    {group.payments.map((p) => (
                                        <div key={p.number} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                                            <div className="min-w-0">
                                                <p className="truncate">{p.customer}</p>
                                                <p className="text-muted-foreground text-xs">
                                                    {can('prestamos.ver') ? (
                                                        <Link href={route('admin.loans.show', p.loan_code)} className="hover:underline">
                                                            {p.loan}
                                                        </Link>
                                                    ) : (
                                                        p.loan
                                                    )}{' '}
                                                    · {formatDateTime(p.paid_at)} · {p.method_label} · a {distance(p.distance_meters)}
                                                </p>
                                            </div>
                                            <span className="num shrink-0 font-medium">{money(p.amount)}</span>
                                            {can('prestamos.ver') && <ViewLink label="Ver préstamo" href={route('admin.loans.show', p.loan_code)} />}
                                        </div>
                                    ))}
                                </div>
                            )}
                            {can('rendiciones.crear') && (
                                <div className="border-t p-4">
                                    <Button className="btn-brand w-full" disabled={!cashRegister} onClick={() => setReceiving(group)}>
                                        <Wallet /> Recibir rendición
                                    </Button>
                                </div>
                            )}
                        </Panel>
                    ))}
                    {pending.length === 0 && (
                        <div className="surface text-muted-foreground rounded-xl p-10 text-center text-sm md:col-span-2 xl:col-span-3">
                            Ningún cobrador tiene dinero pendiente de rendir.
                        </div>
                    )}
                </div>

                <Panel className="overflow-hidden">
                    <PanelHeader title="Historial" />
                    <DataTable
                        head={
                            <>
                                <Th>Rendición</Th>
                                <Th>Cobrador</Th>
                                <Th>Fecha</Th>
                                <Th align="right">Esperado</Th>
                                <Th align="right">Entregó</Th>
                                <Th align="right">Diferencia</Th>
                                <Th className="hidden md:table-cell">Recibió</Th>
                                <Th align="right" className="w-px">
                                    Acciones
                                </Th>
                            </>
                        }
                    >
                        {history.data.map((row) => (
                            <tr key={row.code}>
                                <Td className="font-mono font-medium">{row.number}</Td>
                                <Td>
                                    <p>{row.collector}</p>
                                    <p className="text-muted-foreground text-xs">{row.payments_count} cobro(s)</p>
                                </Td>
                                <Td className="whitespace-nowrap">{formatDateTime(row.settled_at)}</Td>
                                <Td align="right">{money(row.expected_cash)}</Td>
                                <Td align="right">{money(row.delivered_cash)}</Td>
                                <Td align="right" className={toNumber(row.difference) === 0 ? 'text-emerald-600' : 'font-semibold text-rose-600'}>
                                    {money(row.difference)}
                                </Td>
                                <Td className="hidden md:table-cell">
                                    <p>{row.received_by}</p>
                                    <p className="text-muted-foreground text-xs">Caja {row.cash_register}</p>
                                </Td>
                                <Td align="right">
                                    <RowActions>
                                        <DetailAction
                                            label="Ver rendición"
                                            title={'Rendición ' + row.number}
                                            fields={{
                                                Cobrador: row.collector,
                                                Fecha: formatDateTime(row.settled_at),
                                                Caja: row.cash_register,
                                                Recibió: row.received_by,
                                                Cobros: row.payments_count,
                                                'Otros medios': money(row.non_cash_amount),
                                                'Efectivo esperado': money(row.expected_cash),
                                                Entregado: money(row.delivered_cash),
                                                Diferencia: money(row.difference),
                                                Nota: row.notes,
                                            }}
                                        />
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {history.data.length === 0 && <EmptyRow colSpan={8} text="Todavía no hay rendiciones." />}
                    </DataTable>
                    <Pagination paginator={history} itemName="rendiciones" />
                </Panel>
            </div>

            <ReceiveDialog group={receiving} onClose={() => setReceiving(null)} />
        </AdminLayout>
    );
}

function ReceiveDialog({ group, onClose }: { group: PendingGroup | null; onClose: () => void }) {
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({ collector_id: '', delivered_cash: '', notes: '' });

    useEffect(() => {
        if (group) {
            reset();
            clearErrors();
            setData((d) => ({ ...d, collector_id: String(group.collector_id), delivered_cash: String(toNumber(group.expected_cash)) }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [group]);

    const difference = Math.round((toNumber(data.delivered_cash) - toNumber(group?.expected_cash)) * 100) / 100;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.settlements.store'), { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open={group !== null} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Recibir rendición de {group?.collector}</DialogTitle>
                        <DialogDescription>
                            Cuenta el efectivo que entrega. Debe entregar {money(group?.expected_cash)}. Los cobros por QR o transferencia solo se
                            marcan como rendidos.
                        </DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['cash_register', 'collector_id']} />
                    <Field label="Efectivo recibido (Bs)" required error={errors.delivered_cash}>
                        <Input
                            type="number"
                            step="0.01"
                            min={0}
                            value={data.delivered_cash}
                            onChange={(e) => setData('delivered_cash', e.target.value)}
                            className="num h-12 text-2xl font-bold"
                            autoFocus
                        />
                    </Field>
                    {difference !== 0 && (
                        <p
                            className={cn(
                                'rounded-lg p-3 text-sm font-medium',
                                difference > 0 ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-700',
                            )}
                        >
                            {difference > 0 ? 'Sobrante' : 'Faltante'} de {money(Math.abs(difference))}. Queda registrado en la rendición.
                        </p>
                    )}
                    <Field label="Nota (opcional)" error={errors.notes}>
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Recibir {money(data.delivered_cash)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
