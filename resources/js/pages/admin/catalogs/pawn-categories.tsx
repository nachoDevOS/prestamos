import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { Field, Toggle } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { StatusBadge } from '@/components/admin/common/user-badges';
import { KindIcon } from '@/components/admin/lending/kind-icon';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { toNumber } from '@/lib/money';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type Option } from '@/types/admin/lending';
import { Head, router, useForm } from '@inertiajs/react';
import { Gem, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Categorías de prenda  (ruta /admin/pawn-categories, permiso catalogos.ver)
 * Props: PawnCategoryController@index. Interés mensual, % del avalúo que se presta, días de gracia y datos a pedir.
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Catálogos', href: '/admin/pawn-categories' },
    { title: 'Categorías de prenda', href: '/admin/pawn-categories' },
];

interface CategoryRow {
    id: number;
    name: string;
    kind: string;
    monthly_interest_rate: string;
    loan_to_value: string;
    grace_days: number;
    features: string[] | null;
    description: string | null;
    is_active: boolean;
}

interface Props {
    categories: Paginated<CategoryRow>;
    filters: ListFilters;
    kinds: Option[];
}

function categoryFields(category: CategoryRow) {
    return (
        [
            ...(category.kind === 'jewelry' ? ['Peso', 'Quilataje'] : category.kind === 'silver' ? ['Peso', 'Ley'] : []),
            ...(category.features ?? []),
        ].join(', ') || '—'
    );
}

export default function PawnCategories({ categories, filters, kinds }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.pawn-categories.index', filters);
    const [editing, setEditing] = useState<CategoryRow | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [deleting, setDeleting] = useState<CategoryRow | null>(null);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Categorías de prenda" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Gem}
                    title="Categorías de prenda"
                    description="Joyas, electrónicos, vehículos… con su interés mensual y cuánto se presta sobre el avalúo."
                    actions={
                        can('catalogos.crear') && (
                            <Button
                                className="btn-brand"
                                onClick={() => {
                                    setEditing(null);
                                    setFormOpen(true);
                                }}
                            >
                                <Plus /> Nueva categoría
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
                        searchPlaceholder="Nombre…"
                    />
                    <DataTable
                        head={
                            <>
                                <Th>Categoría</Th>
                                <Th align="right">Interés mensual</Th>
                                <Th align="right">Recomendado</Th>
                                <Th align="right">Gracia</Th>
                                <Th className="hidden md:table-cell">Datos que se piden</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {categories.data.map((category) => (
                            <tr key={category.id}>
                                <Td>
                                    <div className="flex items-center gap-2.5">
                                        <KindIcon kind={category.kind} />
                                        <div>
                                            <p className="font-medium">{category.name}</p>
                                            <p className="text-muted-foreground text-xs">{kinds.find((k) => k.id === category.kind)?.name}</p>
                                        </div>
                                    </div>
                                </Td>
                                <Td align="right">{toNumber(category.monthly_interest_rate)}%</Td>
                                <Td align="right">{toNumber(category.loan_to_value)}% del avalúo</Td>
                                <Td align="right">{category.grace_days} d</Td>
                                <Td className="text-muted-foreground hidden text-xs md:table-cell">{categoryFields(category)}</Td>
                                <Td>
                                    <StatusBadge active={category.is_active} />
                                </Td>
                                <Td>
                                    <RowActions>
                                        <DetailAction
                                            label="Ver categoría"
                                            title={category.name}
                                            fields={{
                                                Tipo: kinds.find((k) => k.id === category.kind)?.name,
                                                'Interés mensual': toNumber(category.monthly_interest_rate) + '%',
                                                Recomendado: toNumber(category.loan_to_value) + '% del avalúo',
                                                Gracia: category.grace_days + ' días',
                                                'Datos que se piden': categoryFields(category),
                                                Descripción: category.description,
                                            }}
                                        />
                                        {can('catalogos.editar') && (
                                            <ActionButton
                                                icon={Pencil}
                                                label="Editar"
                                                tone="warning"
                                                onClick={() => {
                                                    setEditing(category);
                                                    setFormOpen(true);
                                                }}
                                            />
                                        )}
                                        {can('catalogos.eliminar') && (
                                            <ActionButton icon={Trash2} label="Eliminar" tone="danger" onClick={() => setDeleting(category)} />
                                        )}
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {categories.data.length === 0 && <EmptyRow colSpan={7} text="Todavía no hay categorías." />}
                    </DataTable>
                    <Pagination paginator={categories} itemName="categorías" />
                </div>
            </div>

            <CategoryFormDialog open={formOpen} onClose={() => setFormOpen(false)} category={editing} kinds={kinds} />
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title={`¿Eliminar ${deleting?.name}?`}
                description="Ya no se podrá usar en empeños nuevos."
                confirmLabel="Eliminar"
                destructive
                onConfirm={(done) =>
                    deleting && router.delete(route('admin.pawn-categories.destroy', deleting.id), { preserveScroll: true, onFinish: done })
                }
            />
        </AdminLayout>
    );
}

function CategoryFormDialog({
    open,
    onClose,
    category,
    kinds,
}: {
    open: boolean;
    onClose: () => void;
    category: CategoryRow | null;
    kinds: Option[];
}) {
    const [feature, setFeature] = useState('');
    const { data, setData, post, put, processing, errors, clearErrors } = useForm({
        name: '',
        kind: 'other',
        monthly_interest_rate: '10',
        loan_to_value: '60',
        grace_days: '15',
        features: [] as string[],
        description: '',
        is_active: true as boolean,
    });

    useEffect(() => {
        if (!open) return;
        clearErrors();
        setFeature('');
        setData({
            name: category?.name ?? '',
            kind: category?.kind ?? 'other',
            monthly_interest_rate: category ? String(toNumber(category.monthly_interest_rate)) : '10',
            loan_to_value: category ? String(toNumber(category.loan_to_value)) : '60',
            grace_days: category ? String(category.grace_days) : '15',
            features: category?.features ?? [],
            description: category?.description ?? '',
            is_active: category?.is_active ?? true,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, category]);

    const addFeature = () => {
        const value = feature.trim();
        if (value && !data.features.includes(value)) setData('features', [...data.features, value]);
        setFeature('');
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        if (category) {
            put(route('admin.pawn-categories.update', category.id), options);
        } else {
            post(route('admin.pawn-categories.store'), options);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>{category ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Nombre" required error={errors.name}>
                            <Input value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="Ej: Celulares" />
                        </Field>
                        <Field label="Tipo" required error={errors.kind}>
                            <SimpleSelect options={kinds} value={data.kind} onChange={(v) => setData('kind', v)} />
                        </Field>
                        <Field label="Interés mensual (%)" required error={errors.monthly_interest_rate}>
                            <Input
                                type="number"
                                step="0.01"
                                min={0}
                                value={data.monthly_interest_rate}
                                onChange={(e) => setData('monthly_interest_rate', e.target.value)}
                            />
                        </Field>
                        <Field
                            label="Préstamo recomendado (% del avalúo)"
                            required
                            error={errors.loan_to_value}
                            hint="Se sugiere al empeñar; se puede prestar más, hasta el avalúo."
                        >
                            <Input
                                type="number"
                                step="0.01"
                                min={1}
                                max={100}
                                value={data.loan_to_value}
                                onChange={(e) => setData('loan_to_value', e.target.value)}
                            />
                        </Field>
                        <Field
                            label="Días de gracia"
                            required
                            error={errors.grace_days}
                            hint="Días después del vencimiento antes de poder pasar las prendas a inventario."
                        >
                            <Input type="number" min={0} value={data.grace_days} onChange={(e) => setData('grace_days', e.target.value)} />
                        </Field>
                        <Field label="Descripción" error={errors.description}>
                            <Input value={data.description} onChange={(e) => setData('description', e.target.value)} />
                        </Field>
                    </div>
                    <Field
                        label="Datos a pedir de cada prenda"
                        error={errors.features}
                        hint={
                            data.kind === 'jewelry'
                                ? 'Peso y quilataje se piden siempre en joyas de oro (calculan el valor del oro). Aquí agrega otros: Tipo de joya, Piedras…'
                                : data.kind === 'silver'
                                  ? 'Peso y ley (900, 925, 950) se piden siempre en joyas de plata (calculan su valor). Aquí agrega otros: Tipo de joya, Piedras…'
                                  : 'Ej: Marca, Modelo, N° de serie, Placa, Chasis.'
                        }
                    >
                        <div className="flex gap-2">
                            <Input
                                value={feature}
                                onChange={(e) => setFeature(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addFeature();
                                    }
                                }}
                                placeholder="Escribe y presiona Enter"
                            />
                            <Button type="button" variant="outline" onClick={addFeature}>
                                Agregar
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {data.features.map((f) => (
                                <span key={f} className="bg-muted inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs">
                                    {f}
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setData(
                                                'features',
                                                data.features.filter((x) => x !== f),
                                            )
                                        }
                                        aria-label={`Quitar ${f}`}
                                    >
                                        <X className="size-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    </Field>
                    <Toggle checked={data.is_active} onChange={(v) => setData('is_active', v)} label="Activa" />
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
