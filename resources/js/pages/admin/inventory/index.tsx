import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { ManualInventoryDialog } from '@/components/admin/lending/manual-inventory-dialog';
import { SalePriceField } from '@/components/admin/lending/sale-price-field';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { money, moneyShort, sumMoney, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type InventoryRow, type ListFilters, type OpenCashRegister, type Option } from '@/types/admin/lending';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Boxes, Gem, Pencil, Plus, Printer, ShoppingCart, Tag, Trash2, TrendingUp } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Inventario de prendas adjudicadas y artículos manuales  (ruta /admin/inventory, permiso inventario.ver)
 * Props: InventoryController@index. La selección opcional inicia el carrito en la pantalla de venta.
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Empeños', href: '/admin/pawns' },
    { title: 'Inventario', href: '/admin/inventory' },
];

interface Props {
    items: Paginated<InventoryRow>;
    filters: ListFilters;
    stats: { available: number; cost: string; value: string; sold_month: string | null };
    statuses: Option[];
    origins: Option[];
    categories: (Option & { is_active: boolean })[];
    cashRegister: OpenCashRegister;
}

export default function InventoryIndex({ items, filters, stats, statuses, origins, categories, cashRegister }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const applyFilters = useFilters('admin.inventory.index', filters);
    const [selected, setSelected] = useState<InventoryRow[]>([]);
    const [pricing, setPricing] = useState<InventoryRow | null>(null);
    const [manual, setManual] = useState<InventoryRow | 'new' | null>(null);
    const [removing, setRemoving] = useState<InventoryRow | null>(null);
    const updateSelection = (updated: InventoryRow) => setSelected((current) => current.map((item) => (item.code === updated.code ? updated : item)));
    const isAvailableView = (filters.status ?? 'available') === 'available';

    const toggle = (item: InventoryRow) =>
        setSelected((current) => (current.some((i) => i.code === item.code) ? current.filter((i) => i.code !== item.code) : [...current, item]));

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Inventario" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Boxes}
                    title="Inventario"
                    description="Prendas adjudicadas y artículos registrados a mano."
                    actions={
                        <>
                            {can('inventario.crear') && (
                                <Button className="btn-brand" onClick={() => setManual('new')}>
                                    <Plus /> Registrar artículo
                                </Button>
                            )}
                            {can('ventas.crear') && (
                                <>
                                    {selected.length > 0 && (
                                        <span className="num text-muted-foreground text-xs">
                                            {selected.length} {selected.length === 1 ? 'artículo' : 'artículos'} ·{' '}
                                            {money(sumMoney(selected.map((item) => item.sale_price)))}
                                        </span>
                                    )}
                                    <Button asChild className="btn-brand">
                                        <Link href={route('admin.pos', selected.length ? { cart: selected.map((item) => item.code) } : {})}>
                                            <ShoppingCart /> Vender
                                        </Link>
                                    </Button>
                                </>
                            )}
                        </>
                    }
                />

                {!cashRegister && can('ventas.crear') && <NoCashRegisterNotice action="vender" />}

                {!manual && <ErrorsAlert keys={['item']} />}
                <StatGrid>
                    <StatCard icon={Boxes} label="Disponibles" value={stats.available} />
                    <StatCard icon={Tag} label="Costo en inventario" value={moneyShort(stats.cost)} tone="slate" />
                    <StatCard icon={Gem} label="Valor de venta" value={moneyShort(stats.value)} tone="violet" />
                    {stats.sold_month !== null && (
                        <StatCard icon={TrendingUp} label="Vendido este mes" value={moneyShort(stats.sold_month)} tone="green" colorValue />
                    )}
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="Artículo o N°…"
                    >
                        <SimpleSelect
                            className="w-36"
                            options={statuses}
                            value={filters.status ?? 'available'}
                            onChange={(status) => applyFilters({ status })}
                        />
                        <SimpleSelect
                            className="w-44"
                            options={categories}
                            value={filters.category}
                            onChange={(category) => applyFilters({ category })}
                            allLabel="Todas las categorías"
                        />
                        <SimpleSelect
                            className="w-44"
                            options={origins}
                            value={filters.origin}
                            onChange={(origin) => applyFilters({ origin })}
                            allLabel="Todos los orígenes"
                        />
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                {isAvailableView && can('ventas.crear') && <Th className="w-10" />}
                                <Th>Artículo</Th>
                                <Th className="hidden md:table-cell">Categoría</Th>
                                <Th align="right">Costo</Th>
                                <Th align="right">Precio</Th>
                                <Th align="right">Margen</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {items.data.map((item) => (
                            <tr key={item.code}>
                                {isAvailableView && can('ventas.crear') && (
                                    <Td>
                                        <input
                                            type="checkbox"
                                            checked={selected.some((i) => i.code === item.code)}
                                            onChange={() => toggle(item)}
                                            className="accent-primary size-4"
                                            aria-label={`Elegir ${item.name}`}
                                        />
                                    </Td>
                                )}
                                <Td>
                                    <div className="flex items-center gap-3">
                                        {item.photo ? (
                                            <img src={imageUrl(item.photo) ?? ''} alt="" className="size-10 rounded-md object-cover" />
                                        ) : (
                                            <div className="bg-muted flex size-10 items-center justify-center rounded-md">
                                                <Gem className="text-muted-foreground size-4" />
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            <p className="truncate font-medium">{item.name}</p>
                                            <p className="text-muted-foreground font-mono text-xs">
                                                {item.number}
                                                {item.sold_at && ` · vendido ${formatDay(item.sold_at)}`}
                                            </p>
                                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                                <ToneBadge tone={item.origin_tone}>{item.origin_label}</ToneBadge>
                                                {item.pawn_code && can('empenos.ver') ? (
                                                    <Link
                                                        className="text-primary font-medium underline-offset-2 hover:underline"
                                                        href={route('admin.pawns.show', item.pawn_code)}
                                                    >
                                                        {item.pawn_number}
                                                    </Link>
                                                ) : (
                                                    item.pawn_number
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </Td>
                                <Td className="hidden md:table-cell">{item.category}</Td>
                                <Td align="right">{money(item.cost)}</Td>
                                <Td align="right" className="font-semibold">
                                    {money(item.sale_price)}
                                </Td>
                                <Td align="right" className={toNumber(item.margin) >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                    {money(item.margin)}
                                </Td>
                                <Td>
                                    <ToneBadge tone={item.status === 'available' ? 'green' : 'slate'} dot>
                                        {item.status_label}
                                    </ToneBadge>
                                </Td>
                                <Td>
                                    <RowActions>
                                        <DetailAction
                                            label="Ver artículo"
                                            title={item.name}
                                            fields={{
                                                Código: item.number,
                                                Origen: item.origin_label,
                                                Empeño: item.pawn_number,
                                                Estado: item.status_label,
                                                Categoría: item.category,
                                                Ingreso: formatDay(item.created_at),
                                                Costo: money(item.cost),
                                                Precio: money(item.sale_price),
                                                Margen: money(item.margin),
                                                Venta: item.sold_at ? formatDay(item.sold_at) : null,
                                            }}
                                        >
                                            {item.photo && (
                                                <img
                                                    src={imageUrl(item.photo) ?? ''}
                                                    alt={item.name}
                                                    className="max-h-52 w-full rounded-md object-contain"
                                                />
                                            )}
                                            {item.description && <p className="text-sm">{item.description}</p>}
                                        </DetailAction>
                                        {item.status === 'available' && can('inventario.editar') && (
                                            <ActionButton icon={Tag} label="Cambiar precio" tone="warning" onClick={() => setPricing(item)} />
                                        )}
                                        {item.status === 'available' && item.origin === 'manual' && (
                                            <>
                                                {can('inventario.crear') && (
                                                    <ActionButton icon={Pencil} label="Editar artículo" onClick={() => setManual(item)} />
                                                )}
                                                {can('inventario.eliminar') && (
                                                    <ActionButton icon={Trash2} tone="danger" label="Dar de baja" onClick={() => setRemoving(item)} />
                                                )}
                                            </>
                                        )}
                                        {item.sale_code && can('ventas.ver') && (
                                            <ActionButton
                                                icon={Printer}
                                                label="Imprimir recibo de venta"
                                                tone="print"
                                                onClick={() =>
                                                    item.sale_code && window.open(route('admin.sales.receipt', item.sale_code), '_blank', 'noopener')
                                                }
                                            />
                                        )}
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {items.data.length === 0 && <EmptyRow colSpan={isAvailableView && can('ventas.crear') ? 8 : 7} text="No hay artículos." />}
                    </DataTable>
                    <Pagination paginator={items} itemName="artículos" />
                </div>
            </div>

            <PriceDialog item={pricing} onClose={() => setPricing(null)} onSaved={updateSelection} />
            {manual && (
                <ManualInventoryDialog
                    item={manual === 'new' ? null : manual}
                    categories={categories.filter((category) => category.is_active)}
                    onClose={() => setManual(null)}
                    onSaved={updateSelection}
                />
            )}
            {removing && (
                <ConfirmDialog
                    open
                    title={`¿Dar de baja ${removing.number} · ${removing.name}?`}
                    description="El artículo deja de estar a la venta. Queda registrado quién lo dio de baja."
                    confirmLabel="Dar de baja"
                    destructive
                    onClose={() => setRemoving(null)}
                    onConfirm={(done) =>
                        router.delete(route('admin.inventory.destroy', removing.code), {
                            preserveScroll: true,
                            onSuccess: () => setSelected((current) => current.filter((item) => item.code !== removing.code)),
                            onFinish: done,
                        })
                    }
                />
            )}
        </AdminLayout>
    );
}

function PriceDialog({ item, onClose, onSaved }: { item: InventoryRow | null; onClose: () => void; onSaved: (item: InventoryRow) => void }) {
    const { data, setData, put, processing, errors, clearErrors } = useForm({ sale_price: '' });

    useEffect(() => {
        if (item) {
            const currentPrice = toNumber(item.sale_price);
            setData('sale_price', Number.isInteger(currentPrice) && currentPrice > 0 ? String(currentPrice) : '');
            clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [item]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (item && data.sale_price && !processing) {
            put(route('admin.inventory.update', item.code), {
                preserveScroll: true,
                onSuccess: () => {
                    onSaved({ ...item, sale_price: data.sale_price });
                    onClose();
                },
            });
        }
    };

    return (
        <Dialog open={item !== null} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Precio de venta</DialogTitle>
                        <DialogDescription>
                            {item?.name} · costo {money(item?.cost)} · precio actual {money(item?.sale_price)}
                        </DialogDescription>
                    </DialogHeader>
                    <SalePriceField
                        id="inventory-sale-price"
                        label="Nuevo precio"
                        error={errors.sale_price}
                        value={data.sale_price}
                        disabled={processing}
                        onChange={(price) => {
                            setData('sale_price', price);
                            clearErrors();
                        }}
                        autoFocus
                    />
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing || !data.sale_price}>
                            Guardar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
