import { DataTable, Detail, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { countTotal, DenominationCounter, type Breakdown } from '@/components/admin/lending/denomination-counter';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime } from '@/lib/format';
import { money, moneyShort, sumMoney, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { type CashRegisterRow, type Option } from '@/types/admin/lending';
import { Head, useForm } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, LoaderCircle, Lock, Plus, Scale, Vault, Wallet } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Detalle de una caja  (ruta /admin/cash/{code})
 * Props: CashRegisterController@show. Movimientos manuales (cajas.editar) y cierre con arqueo (cajas.cerrar).
 */

interface RegisterDetail extends CashRegisterRow {
    opening_breakdown: Record<string, number> | null;
    closing_breakdown: Record<string, number> | null;
    expected_amount: string | null;
    counted_amount: string | null;
    notes: string | null;
    closed_by: string | null;
    is_mine: boolean;
    /** Cobrado por QR: no está en el cajón ni entra al arqueo */
    qr_total: string;
}

interface Movement {
    id: number;
    type: string;
    type_label: string;
    direction: 'in' | 'out';
    amount: string;
    method: 'cash' | 'qr';
    method_label: string;
    concept: string;
    category: string | null;
    occurred_at: string;
    user: string | null;
}

interface Total {
    type: string;
    label: string;
    direction: 'in' | 'out';
    count: number;
    total: string;
}

interface Props {
    register: RegisterDetail;
    movements: Movement[];
    totals: Total[];
    manualTypes: Option[];
    expenseCategories: string[];
    denominations: string[];
}

export default function CashShow({ register, movements, totals, manualTypes, expenseCategories, denominations }: Props) {
    const can = useCan();
    const [moving, setMoving] = useState(false);
    const [closing, setClosing] = useState(false);
    const isOpen = register.status === 'open';

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Cajas', href: '/admin/cash' },
        { title: register.number, href: route('admin.cash.show', register.code) },
    ];

    const totalIn = sumMoney(totals.filter((t) => t.direction === 'in').map((t) => t.total));
    const totalOut = sumMoney(totals.filter((t) => t.direction === 'out').map((t) => t.total));

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={`Caja ${register.number}`} />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Vault}
                    title={
                        <span className="flex flex-wrap items-center gap-3">
                            Caja <span className="font-mono">{register.number}</span>
                            <ToneBadge tone={isOpen ? 'green' : 'slate'} dot>
                                {register.status_label}
                            </ToneBadge>
                        </span>
                    }
                    description={`${register.user} · abierta ${formatDateTime(register.opened_at)}`}
                    actions={
                        isOpen && (
                            <>
                                {can('cajas.editar') && (
                                    <Button variant="outline" onClick={() => setMoving(true)}>
                                        <Plus /> Ingreso / gasto
                                    </Button>
                                )}
                                {can('cajas.cerrar') && (
                                    <Button className="btn-brand" onClick={() => setClosing(true)}>
                                        <Lock /> Cerrar caja
                                    </Button>
                                )}
                            </>
                        )
                    }
                />

                <ErrorsAlert keys={['cash_register', 'amount']} />

                <StatGrid>
                    <StatCard
                        icon={Wallet}
                        label={isOpen ? 'Efectivo en caja' : 'Efectivo esperado'}
                        value={moneyShort(register.balance)}
                        hint={toNumber(register.qr_total) !== 0 ? `Cobrado por QR (aparte): ${money(register.qr_total)}` : undefined}
                    />
                    <StatCard icon={ArrowDownLeft} label="Entradas en efectivo" value={moneyShort(totalIn)} tone="green" colorValue />
                    <StatCard icon={ArrowUpRight} label="Salidas en efectivo" value={moneyShort(totalOut)} tone="red" colorValue />
                    {isOpen ? (
                        <StatCard icon={Scale} label="Movimientos" value={movements.length} tone="slate" />
                    ) : (
                        <StatCard
                            icon={Scale}
                            label="Arqueo"
                            value={moneyShort(register.difference)}
                            hint={`Contado ${money(register.counted_amount)} · ${toNumber(register.difference) === 0 ? 'cuadra' : toNumber(register.difference) > 0 ? 'sobrante' : 'faltante'}`}
                            tone={toNumber(register.difference) === 0 ? 'green' : 'red'}
                            colorValue
                        />
                    )}
                </StatGrid>

                <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                    <Panel>
                        <PanelHeader title="Resumen por tipo" />
                        <div className="divide-y">
                            {totals.map((total) => (
                                <div key={total.type} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                    <span>
                                        {total.label} <span className="text-muted-foreground text-xs">× {total.count}</span>
                                    </span>
                                    <span className={cn('num font-medium', total.direction === 'in' ? 'text-emerald-600' : 'text-rose-600')}>
                                        {total.direction === 'in' ? '+' : '−'} {money(total.total)}
                                    </span>
                                </div>
                            ))}
                        </div>
                        {!isOpen && (
                            <div className="grid grid-cols-2 gap-4 border-t p-4">
                                <Detail label="Cerró">{register.closed_by ?? '—'}</Detail>
                                <Detail label="Cierre">{formatDateTime(register.closed_at)}</Detail>
                                {register.notes && <Detail label="Nota">{register.notes}</Detail>}
                            </div>
                        )}
                    </Panel>

                    <Panel className="overflow-hidden">
                        <PanelHeader title="Movimientos" />
                        <DataTable
                            head={
                                <>
                                    <Th>Hora</Th>
                                    <Th>Tipo</Th>
                                    <Th>Concepto</Th>
                                    <Th align="right">Monto</Th>
                                    <Th className="hidden xl:table-cell">Usuario</Th>
                                    <Th align="right" className="w-px">
                                        Acciones
                                    </Th>
                                </>
                            }
                        >
                            {movements.map((movement) => (
                                <tr key={movement.id}>
                                    <Td className="whitespace-nowrap">{formatDateTime(movement.occurred_at)}</Td>
                                    <Td>
                                        <ToneBadge tone={movement.direction === 'in' ? 'green' : 'red'}>{movement.type_label}</ToneBadge>
                                    </Td>
                                    <Td>
                                        <p>
                                            {movement.concept}
                                            {movement.method === 'qr' && (
                                                <ToneBadge tone="blue" className="ml-2 align-middle">
                                                    QR
                                                </ToneBadge>
                                            )}
                                        </p>
                                        {movement.category && <p className="text-muted-foreground text-xs">{movement.category}</p>}
                                    </Td>
                                    <Td
                                        align="right"
                                        className={cn('font-semibold', movement.direction === 'in' ? 'text-emerald-600' : 'text-rose-600')}
                                    >
                                        {movement.direction === 'in' ? '+' : '−'} {money(movement.amount)}
                                    </Td>
                                    <Td className="text-muted-foreground hidden xl:table-cell">{movement.user}</Td>
                                    <Td align="right">
                                        <RowActions>
                                            <DetailAction
                                                label="Ver movimiento"
                                                title={movement.type_label}
                                                fields={{
                                                    Fecha: formatDateTime(movement.occurred_at),
                                                    Usuario: movement.user,
                                                    Monto: (movement.direction === 'in' ? '+' : '−') + money(movement.amount),
                                                    Método: movement.method_label,
                                                    Categoría: movement.category,
                                                    Concepto: movement.concept,
                                                }}
                                            />
                                        </RowActions>
                                    </Td>
                                </tr>
                            ))}
                            {movements.length === 0 && <EmptyRow colSpan={6} text="Sin movimientos." />}
                        </DataTable>
                    </Panel>
                </div>
            </div>

            {isOpen && (
                <>
                    <MovementDialog
                        open={moving}
                        onClose={() => setMoving(false)}
                        code={register.code}
                        types={manualTypes}
                        categories={expenseCategories}
                    />
                    <CloseDialog open={closing} onClose={() => setClosing(false)} register={register} denominations={denominations} />
                </>
            )}
        </AdminLayout>
    );
}

function MovementDialog({
    open,
    onClose,
    code,
    types,
    categories,
}: {
    open: boolean;
    onClose: () => void;
    code: string;
    types: Option[];
    categories: string[];
}) {
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        type: String(types[0]?.id ?? 'deposit'),
        amount: '',
        concept: '',
        category: '',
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
        post(route('admin.cash.movements.store', code), { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Movimiento manual</DialogTitle>
                        <DialogDescription>Ingreso de efectivo, retiro o gasto del negocio.</DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['cash_register', 'amount']} />
                    <Field label="Tipo" required error={errors.type}>
                        <SimpleSelect options={types} value={data.type} onChange={(v) => setData('type', v)} />
                    </Field>
                    {data.type === 'expense' && (
                        <Field label="Categoría del gasto" required error={errors.category}>
                            <SimpleSelect
                                options={categories.map((c) => ({ id: c, name: c }))}
                                value={data.category}
                                onChange={(v) => setData('category', v)}
                            />
                        </Field>
                    )}
                    <Field label="Monto (Bs)" required error={errors.amount}>
                        <Input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={data.amount}
                            onChange={(e) => setData('amount', e.target.value)}
                            className="num font-semibold"
                        />
                    </Field>
                    <Field label="Concepto" required error={errors.concept}>
                        <Input value={data.concept} onChange={(e) => setData('concept', e.target.value)} placeholder="Ej: Gasolina moto cobrador 2" />
                    </Field>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Registrar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function CloseDialog({
    open,
    onClose,
    register,
    denominations,
}: {
    open: boolean;
    onClose: () => void;
    register: RegisterDetail;
    denominations: string[];
}) {
    const { data, setData, post, processing, errors, reset } = useForm<{ breakdown: Breakdown; notes: string }>({ breakdown: {}, notes: '' });

    useEffect(() => {
        if (open) reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const counted = countTotal(data.breakdown);
    const difference = Math.round((counted - toNumber(register.balance)) * 100) / 100;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.cash.close', register.code), { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-xl">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Cerrar caja {register.number}</DialogTitle>
                        <DialogDescription>
                            Cuenta el efectivo que hay en la caja. Después de cerrar no se pueden registrar más movimientos.
                        </DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['cash_register']} />
                    <DenominationCounter denominations={denominations} value={data.breakdown} onChange={(b) => setData('breakdown', b)} />
                    <Field label="Nota (opcional)" error={errors.notes}>
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>
                    <div className="bg-muted/50 grid grid-cols-3 gap-3 rounded-lg p-3 text-center">
                        <div>
                            <p className="text-muted-foreground text-xs">Esperado</p>
                            <p className="num font-semibold">{money(register.balance)}</p>
                        </div>
                        <div>
                            <p className="text-muted-foreground text-xs">Contado</p>
                            <p className="num font-semibold">{money(counted)}</p>
                        </div>
                        <div>
                            <p className="text-muted-foreground text-xs">{difference === 0 ? 'Cuadra' : difference > 0 ? 'Sobrante' : 'Faltante'}</p>
                            <p className={cn('num font-bold', difference === 0 ? 'text-emerald-600' : 'text-rose-600')}>{money(difference)}</p>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Cerrar caja
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
