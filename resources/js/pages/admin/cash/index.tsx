import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { RowActions, ViewLink } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { countTotal, DenominationCounter, type Breakdown } from '@/components/admin/lending/denomination-counter';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime } from '@/lib/format';
import { money, toNumber } from '@/lib/money';
import { type BreadcrumbItem, type Paginated, type SharedData } from '@/types';
import { type CashRegisterRow, type ListFilters, type OpenCashRegister, type Option } from '@/types/admin/lending';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, LoaderCircle, Plus, Vault } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Cajas  (ruta /admin/cash, permisos cajas.*)
 * Props: CashRegisterController@index. Con cajas.ver se ven todas; si no, solo las propias.
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Caja', href: '/admin/cash' },
    { title: 'Cajas', href: '/admin/cash' },
];

interface Props {
    registers: Paginated<CashRegisterRow>;
    filters: ListFilters;
    mine: OpenCashRegister;
    statuses: Option[];
    users: Option[];
    denominations: string[];
}

export default function CashIndex({ registers, filters, mine, statuses, users, denominations }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.cash.index', filters);
    const [opening, setOpening] = useState(false);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Cajas" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Vault}
                    title="Cajas"
                    description="Apertura con conteo, movimientos del día y cierre con arqueo."
                    actions={
                        <>
                            {mine && (
                                <Button variant="outline" asChild>
                                    <Link href={route('admin.cash.show', mine.code)}>
                                        Mi caja {mine.number} <ArrowRight />
                                    </Link>
                                </Button>
                            )}
                            {can('cajas.crear') && (
                                <Button className="btn-brand" onClick={() => setOpening(true)}>
                                    <Plus /> Abrir caja
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="surface overflow-hidden rounded-xl">
                    <div className="flex flex-wrap items-center gap-2 border-b p-3">
                        <SimpleSelect
                            className="w-40"
                            options={statuses}
                            value={filters.status}
                            onChange={(status) => applyFilters({ status })}
                            allLabel="Todas"
                        />
                        {users.length > 0 && (
                            <SimpleSelect
                                className="w-48"
                                options={users}
                                value={filters.user}
                                onChange={(user) => applyFilters({ user })}
                                allLabel="Todos los cajeros"
                            />
                        )}
                    </div>
                    <DataTable
                        head={
                            <>
                                <Th>Caja</Th>
                                <Th>Cajero</Th>
                                <Th>Abierta</Th>
                                <Th align="right">Apertura</Th>
                                <Th align="right">Saldo</Th>
                                <Th align="right">Diferencia</Th>
                                <Th>Estado</Th>
                                <Th align="right" className="w-px">
                                    Acciones
                                </Th>
                            </>
                        }
                    >
                        {registers.data.map((register) => (
                            <tr key={register.code}>
                                <Td>
                                    <Link
                                        href={route('admin.cash.show', register.code)}
                                        className="text-primary font-mono font-semibold hover:underline"
                                    >
                                        {register.number}
                                    </Link>
                                </Td>
                                <Td>{register.user}</Td>
                                <Td className="whitespace-nowrap">
                                    <p>{formatDateTime(register.opened_at)}</p>
                                    {register.closed_at && (
                                        <p className="text-muted-foreground text-xs">Cerrada {formatDateTime(register.closed_at)}</p>
                                    )}
                                </Td>
                                <Td align="right">{money(register.opening_amount)}</Td>
                                <Td align="right" className="font-semibold">
                                    {money(register.balance)}
                                </Td>
                                <Td align="right">
                                    {register.difference === null ? (
                                        '—'
                                    ) : (
                                        <span className={toNumber(register.difference) === 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                            {money(register.difference)}
                                        </span>
                                    )}
                                </Td>
                                <Td>
                                    <ToneBadge tone={register.status === 'open' ? 'green' : 'slate'} dot>
                                        {register.status_label}
                                    </ToneBadge>
                                </Td>
                                <Td align="right">
                                    <RowActions>
                                        <ViewLink label="Ver caja" href={route('admin.cash.show', register.code)} />
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {registers.data.length === 0 && <EmptyRow colSpan={8} text="No hay cajas." />}
                    </DataTable>
                    <Pagination paginator={registers} itemName="cajas" />
                </div>
            </div>

            <OpenRegisterDialog open={opening} onClose={() => setOpening(false)} users={users} denominations={denominations} />
        </AdminLayout>
    );
}

function OpenRegisterDialog({
    open,
    onClose,
    users,
    denominations,
}: {
    open: boolean;
    onClose: () => void;
    users: Option[];
    denominations: string[];
}) {
    const { auth } = usePage<SharedData>().props;
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm<{ user_id: string; breakdown: Breakdown; notes: string }>({
        user_id: String(auth.user.id),
        breakdown: {},
        notes: '',
    });

    useEffect(() => {
        if (open) {
            reset();
            clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.cash.store'), { onSuccess: () => onClose() });
    };

    // Sin cajas.ver solo puede abrirse su propia caja
    const options = users.length > 0 ? users : [{ id: auth.user.id, name: auth.user.name }];

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-xl">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Abrir caja</DialogTitle>
                        <DialogDescription>Cuenta el efectivo con el que empieza el turno.</DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['cash_register']} />
                    <Field label="Cajero" required error={errors.user_id}>
                        <SimpleSelect options={options} value={data.user_id} onChange={(v) => setData('user_id', v)} />
                    </Field>
                    <DenominationCounter denominations={denominations} value={data.breakdown} onChange={(b) => setData('breakdown', b)} />
                    <Field label="Nota (opcional)" error={errors.notes}>
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>
                    <div className="bg-muted/50 flex items-center justify-between rounded-lg p-3">
                        <span className="text-sm">Monto de apertura</span>
                        <span className="font-display num text-2xl font-bold">{money(countTotal(data.breakdown))}</span>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Abrir caja
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
