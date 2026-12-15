import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { Field, Toggle } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { StatusBadge } from '@/components/admin/common/user-badges';
import { WeekdayPicker, weekdaysLabel } from '@/components/admin/lending/weekday-picker';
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
import { LoaderCircle, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Tipos de préstamo  (ruta /admin/loan-products, permiso catalogos.ver)
 * Props: LoanProductController@index. Cada tipo guarda los valores base: días del préstamo, interés, montos, mora y días sin cobro (días e interés se pueden cambiar al solicitar).
 * La frecuencia de cobro (diario, semanal…) NO va aquí: se elige en cada solicitud.
 * Cambiar un tipo no afecta a los préstamos ya hechos (copian sus condiciones al solicitarse).
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Catálogos', href: '/admin/loan-products' },
    { title: 'Tipos de préstamo', href: '/admin/loan-products' },
];

interface ProductRow {
    id: number;
    name: string;
    description: string | null;
    interest_rate: string;
    min_amount: string;
    max_amount: string | null;
    default_term_days: number;
    collection_weekdays: number[] | null;
    skip_holidays: boolean;
    late_fee_type: string;
    late_fee_value: string;
    grace_days: number;
    is_active: boolean;
    loans_count: number;
}

interface Props {
    products: Paginated<ProductRow>;
    filters: ListFilters;
    lateFeeTypes: Option[];
}

export default function LoanProducts({ products, filters, lateFeeTypes }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.loan-products.index', filters);
    const [editing, setEditing] = useState<ProductRow | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [deleting, setDeleting] = useState<ProductRow | null>(null);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Tipos de préstamo" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Package}
                    title="Tipos de préstamo"
                    description="Días, interés, montos y mora de cada tipo. Al crear un préstamo se pueden cambiar, y ahí se elige si se cobra diario, semanal, quincenal o mensual."
                    actions={
                        can('catalogos.crear') && (
                            <Button
                                className="btn-brand"
                                onClick={() => {
                                    setEditing(null);
                                    setFormOpen(true);
                                }}
                            >
                                <Plus /> Nuevo tipo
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
                        searchPlaceholder="Nombre del tipo…"
                    />
                    <DataTable
                        head={
                            <>
                                <Th>Tipo</Th>
                                <Th align="right">Interés</Th>
                                <Th align="right">Monto</Th>
                                <Th align="right">Días</Th>
                                <Th className="hidden md:table-cell">Mora</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {products.data.map((product) => (
                            <tr key={product.id}>
                                <Td>
                                    <p className="font-medium">{product.name}</p>
                                    <p className="text-muted-foreground text-xs">{product.loans_count} préstamo(s)</p>
                                </Td>
                                <Td align="right">{toNumber(product.interest_rate)}%</Td>
                                <Td align="right">
                                    {money(product.min_amount, false)} – {product.max_amount ? money(product.max_amount, false) : '∞'}
                                </Td>
                                <Td align="right">
                                    <p>{product.default_term_days} días</p>
                                    <p className="text-muted-foreground text-xs">
                                        {weekdaysLabel(product.collection_weekdays ?? [1, 2, 3, 4, 5, 6])}
                                    </p>
                                </Td>
                                <Td className="hidden text-xs md:table-cell">
                                    {product.late_fee_type === 'none' ? (
                                        <span className="text-muted-foreground">Sin mora</span>
                                    ) : (
                                        <>
                                            {product.late_fee_type === 'fixed'
                                                ? `${money(product.late_fee_value)}/día`
                                                : `${toNumber(product.late_fee_value)}%/día`}{' '}
                                            · gracia {product.grace_days} d
                                        </>
                                    )}
                                </Td>
                                <Td>
                                    <StatusBadge active={product.is_active} />
                                </Td>
                                <Td>
                                    <RowActions>
                                        <DetailAction
                                            label="Ver tipo de préstamo"
                                            title={product.name}
                                            fields={{
                                                Interés: toNumber(product.interest_rate) + '%',
                                                Plazo: product.default_term_days + ' días',
                                                Mínimo: money(product.min_amount),
                                                Máximo: product.max_amount ? money(product.max_amount) : 'Sin límite',
                                                'Días de cobro': weekdaysLabel(product.collection_weekdays ?? [1, 2, 3, 4, 5, 6]),
                                                'Omite feriados': product.skip_holidays ? 'Sí' : 'No',
                                                'Mora diaria':
                                                    product.late_fee_type === 'none'
                                                        ? 'Sin mora'
                                                        : product.late_fee_type === 'fixed'
                                                          ? money(product.late_fee_value)
                                                          : toNumber(product.late_fee_value) + '%',
                                                Gracia: product.late_fee_type === 'none' ? '—' : product.grace_days + ' días',
                                                Descripción: product.description,
                                            }}
                                        />
                                        {can('catalogos.editar') && (
                                            <ActionButton
                                                icon={Pencil}
                                                label="Editar"
                                                tone="warning"
                                                onClick={() => {
                                                    setEditing(product);
                                                    setFormOpen(true);
                                                }}
                                            />
                                        )}
                                        {can('catalogos.eliminar') && (
                                            <ActionButton icon={Trash2} label="Eliminar" tone="danger" onClick={() => setDeleting(product)} />
                                        )}
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {products.data.length === 0 && <EmptyRow colSpan={7} text="Todavía no hay tipos de préstamo." />}
                    </DataTable>
                    <Pagination paginator={products} itemName="tipos" />
                </div>
            </div>

            <ProductFormDialog open={formOpen} onClose={() => setFormOpen(false)} product={editing} lateFeeTypes={lateFeeTypes} />
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title={`¿Eliminar ${deleting?.name}?`}
                description="Ya no se podrá usar en solicitudes nuevas. Los préstamos hechos con él no cambian."
                confirmLabel="Eliminar"
                destructive
                onConfirm={(done) =>
                    deleting && router.delete(route('admin.loan-products.destroy', deleting.id), { preserveScroll: true, onFinish: done })
                }
            />
        </AdminLayout>
    );
}

const blank = {
    name: '',
    description: '',
    interest_rate: '20',
    min_amount: '100',
    max_amount: '',
    default_term_days: '24',
    collection_weekdays: [1, 2, 3, 4, 5, 6],
    skip_holidays: true,
    late_fee_type: 'none',
    late_fee_value: '2',
    grace_days: '1',
    is_active: true,
};

function ProductFormDialog({
    open,
    onClose,
    product,
    lateFeeTypes,
}: {
    open: boolean;
    onClose: () => void;
    product: ProductRow | null;
    lateFeeTypes: Option[];
}) {
    const { data, setData, post, put, processing, errors, clearErrors, transform } = useForm(blank);

    useEffect(() => {
        if (!open) return;
        clearErrors();
        setData(
            product
                ? {
                      name: product.name,
                      description: product.description ?? '',
                      interest_rate: String(toNumber(product.interest_rate)),
                      min_amount: String(toNumber(product.min_amount)),
                      max_amount: product.max_amount ? String(toNumber(product.max_amount)) : '',
                      default_term_days: String(product.default_term_days),
                      collection_weekdays: product.collection_weekdays ?? [1, 2, 3, 4, 5, 6],
                      skip_holidays: product.skip_holidays,
                      late_fee_type: product.late_fee_type,
                      late_fee_value: String(toNumber(product.late_fee_value)),
                      grace_days: String(product.grace_days),
                      is_active: product.is_active,
                  }
                : blank,
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, product]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        transform((d) => ({ ...d, max_amount: d.max_amount || null }));
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        if (product) {
            put(route('admin.loan-products.update', product.id), options);
        } else {
            post(route('admin.loan-products.store'), options);
        }
    };

    const number = (key: keyof typeof blank, label: string, step = '1') => (
        <Field label={label} required={key !== 'max_amount'} error={errors[key]}>
            <Input type="number" step={step} min={0} value={String(data[key])} onChange={(e) => setData(key, e.target.value)} className="num" />
        </Field>
    );

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>{product ? 'Editar tipo de préstamo' : 'Nuevo tipo de préstamo'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Nombre" required error={errors.name}>
                            <Input value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="Ej: Comerciante, Asalariado" />
                        </Field>
                        <Field label="Descripción" error={errors.description}>
                            <Input value={data.description} onChange={(e) => setData('description', e.target.value)} />
                        </Field>
                        <div className="grid grid-cols-2 gap-4 sm:col-span-2 sm:grid-cols-4">
                            {number('default_term_days', 'Días del préstamo')}
                            {number('interest_rate', 'Interés (%)', '0.01')}
                            {number('min_amount', 'Monto mínimo', '0.01')}
                            {number('max_amount', 'Monto máximo', '0.01')}
                        </div>
                        <Field label="Tipo de mora" required error={errors.late_fee_type}>
                            <SimpleSelect options={lateFeeTypes} value={data.late_fee_type} onChange={(v) => setData('late_fee_type', v)} />
                        </Field>
                        {data.late_fee_type === 'none' ? (
                            <p className="text-muted-foreground self-end pb-2 text-xs">
                                Las cuotas atrasadas no suman recargo: solo figuran como vencidas.
                            </p>
                        ) : (
                            <div className="grid grid-cols-2 gap-4">
                                {number('late_fee_value', data.late_fee_type === 'fixed' ? 'Mora Bs/día' : 'Mora %/día', '0.01')}
                                {number('grace_days', 'Días de gracia')}
                            </div>
                        )}
                        <Field
                            label="Días de cobro"
                            required
                            error={errors.collection_weekdays}
                            hint={`Se cobra: ${weekdaysLabel(data.collection_weekdays)}. Al crear un préstamo se pueden cambiar.`}
                            className="sm:col-span-2"
                        >
                            <WeekdayPicker value={data.collection_weekdays} onChange={(days) => setData('collection_weekdays', days)} />
                        </Field>
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-3">
                        {/* En la BD se guarda al revés (skip_holidays = no cobrar): aquí se muestra en positivo, apagado por defecto */}
                        <Toggle checked={!data.skip_holidays} onChange={(v) => setData('skip_holidays', !v)} label="Cobrar feriados" />
                        <Toggle checked={data.is_active} onChange={(v) => setData('is_active', v)} label="Activo" />
                    </div>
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
