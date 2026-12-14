import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { Field, Toggle } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { StatusBadge } from '@/components/admin/common/user-badges';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money, toNumber } from '@/lib/money';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type Option } from '@/types/admin/lending';
import { Head, router, useForm } from '@inertiajs/react';
import { LoaderCircle, Map as MapIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Rutas de cobranza  (ruta /admin/routes, permiso rutas.ver)
 * Props: CollectionRouteController@index. Cada ruta tiene un color (se usa en mapas) y un cobrador.
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Cobranza', href: '/admin/routes' },
    { title: 'Rutas', href: '/admin/routes' },
];

const COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#4b5563'];

interface RouteRow {
    id: number;
    name: string;
    color: string;
    description: string | null;
    collector_id: number | null;
    collector: { id: number; name: string } | null;
    is_active: boolean;
    active_loans_count: number;
    portfolio: string | null;
    collected: string | null;
}

interface Props {
    routes: Paginated<RouteRow>;
    filters: ListFilters;
    collectors: Option[];
}

export default function RoutesIndex({ routes, filters, collectors }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.routes.index', filters);
    const [editing, setEditing] = useState<RouteRow | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [deleting, setDeleting] = useState<RouteRow | null>(null);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Rutas de cobranza" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={MapIcon}
                    title="Rutas de cobranza"
                    description="Zonas de la ciudad con su cobrador. Cada préstamo se asigna a una ruta."
                    actions={
                        can('rutas.crear') && (
                            <Button
                                className="btn-brand"
                                onClick={() => {
                                    setEditing(null);
                                    setFormOpen(true);
                                }}
                            >
                                <Plus /> Nueva ruta
                            </Button>
                        )
                    }
                />

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="Nombre de la ruta…"
                    />
                    <DataTable
                        head={
                            <>
                                <Th>Ruta</Th>
                                <Th>Cobrador</Th>
                                <Th align="right">Préstamos vigentes</Th>
                                <Th align="right">Saldo por cobrar</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {routes.data.map((row) => (
                            <tr key={row.id}>
                                <Td>
                                    <div className="flex items-center gap-2.5">
                                        <span className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                                        <div>
                                            <p className="font-medium">{row.name}</p>
                                            {row.description && <p className="text-muted-foreground text-xs">{row.description}</p>}
                                        </div>
                                    </div>
                                </Td>
                                <Td>{row.collector?.name ?? <span className="text-muted-foreground">Sin asignar</span>}</Td>
                                <Td align="right">{row.active_loans_count}</Td>
                                <Td align="right" className="font-semibold">
                                    {money(toNumber(row.portfolio) - toNumber(row.collected))}
                                </Td>
                                <Td>
                                    <StatusBadge active={row.is_active} />
                                </Td>
                                <Td>
                                    <RowActions>
                                        <DetailAction
                                            label="Ver ruta"
                                            title={row.name}
                                            fields={{
                                                Cobrador: row.collector?.name ?? 'Sin asignar',
                                                Estado: row.is_active ? 'Activa' : 'Inactiva',
                                                'Préstamos vigentes': row.active_loans_count,
                                                'Saldo por cobrar': money(toNumber(row.portfolio) - toNumber(row.collected)),
                                                Descripción: row.description,
                                            }}
                                        />
                                        {can('rutas.editar') && (
                                            <ActionButton
                                                icon={Pencil}
                                                label="Editar"
                                                tone="warning"
                                                onClick={() => {
                                                    setEditing(row);
                                                    setFormOpen(true);
                                                }}
                                            />
                                        )}
                                        {can('rutas.eliminar') && (
                                            <ActionButton icon={Trash2} label="Eliminar" tone="danger" onClick={() => setDeleting(row)} />
                                        )}
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {routes.data.length === 0 && <EmptyRow colSpan={6} text="Todavía no hay rutas." />}
                    </DataTable>
                    <Pagination paginator={routes} itemName="rutas" />
                </div>
            </div>

            <RouteFormDialog open={formOpen} onClose={() => setFormOpen(false)} route={editing} collectors={collectors} />
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title={`¿Eliminar la ruta ${deleting?.name}?`}
                description="Solo se puede si no tiene préstamos vigentes."
                confirmLabel="Eliminar"
                destructive
                onConfirm={(done) => deleting && router.delete(route('admin.routes.destroy', deleting.id), { preserveScroll: true, onFinish: done })}
            />
        </AdminLayout>
    );
}

function RouteFormDialog({
    open,
    onClose,
    route: editing,
    collectors,
}: {
    open: boolean;
    onClose: () => void;
    route: RouteRow | null;
    collectors: Option[];
}) {
    const { data, setData, post, put, processing, errors, clearErrors, transform } = useForm({
        name: '',
        color: COLORS[0],
        description: '',
        collector_id: '',
        is_active: true as boolean,
    });

    useEffect(() => {
        if (!open) return;
        clearErrors();
        setData({
            name: editing?.name ?? '',
            color: editing?.color ?? COLORS[0],
            description: editing?.description ?? '',
            collector_id: editing?.collector_id ? String(editing.collector_id) : '',
            is_active: editing?.is_active ?? true,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editing]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        transform((d) => ({ ...d, collector_id: d.collector_id || null }));
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        if (editing) {
            put(route('admin.routes.update', editing.id), options);
        } else {
            post(route('admin.routes.store'), options);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Editar ruta' : 'Nueva ruta'}</DialogTitle>
                    </DialogHeader>
                    <Field label="Nombre" required error={errors.name}>
                        <Input value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="Ej: Zona Norte" autoFocus />
                    </Field>
                    <Field label="Color en el mapa" required error={errors.color}>
                        <div className="flex flex-wrap gap-2">
                            {COLORS.map((color) => (
                                <button
                                    key={color}
                                    type="button"
                                    onClick={() => setData('color', color)}
                                    className={`size-8 rounded-full ring-offset-2 ${data.color === color ? 'ring-foreground ring-2' : ''}`}
                                    style={{ backgroundColor: color }}
                                    aria-label={color}
                                />
                            ))}
                        </div>
                    </Field>
                    <Field label="Cobrador" error={errors.collector_id} hint="Usuarios con permiso de la app de cobranza.">
                        <SimpleSelect
                            options={collectors}
                            value={data.collector_id}
                            onChange={(v) => setData('collector_id', v)}
                            placeholder="Sin asignar"
                        />
                    </Field>
                    <Field label="Descripción" error={errors.description}>
                        <Input
                            value={data.description}
                            onChange={(e) => setData('description', e.target.value)}
                            placeholder="Barrios o calles que cubre"
                        />
                    </Field>
                    <Toggle checked={data.is_active} onChange={(v) => setData('is_active', v)} label="Ruta activa" />
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Guardar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
