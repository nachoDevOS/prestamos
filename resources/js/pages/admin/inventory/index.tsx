import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { EMPTY_PAYMENT, PaymentMethodField, paymentProblem } from '@/components/admin/common/payment-method-field';
import { ActionButton, DetailAction, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { SalePriceField } from '@/components/admin/lending/sale-price-field';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { money, moneyShort, sumMoney, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type OpenCashRegister, type Option } from '@/types/admin/lending';
import { Head, useForm } from '@inertiajs/react';
import { Boxes, Gem, LoaderCircle, Pencil, ShoppingCart, Tag, TrendingUp } from 'lucide-react';
import { FormEventHandler, useEffect, useState } from 'react';

/*
 * PÁGINA: Inventario de prendas adjudicadas y ventas  (ruta /admin/inventory, permiso inventario.ver)
 * Props: InventoryController@index. Vender: marcar artículos y "Vender" (sale a la caja del usuario).
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Empeños', href: '/admin/pawns' },
    { title: 'Inventario', href: '/admin/inventory' },
];

interface InventoryRow {
    code: string;
    number: string;
    name: string;
    description: string | null;
    cost: string;
    sale_price: string;
    photo: string | null;
    sold_at: string | null;
    created_at: string;
    category: string | null;
    status: 'available' | 'sold';
    status_label: string;
    margin: string;
}

interface Props {
    items: Paginated<InventoryRow>;
    filters: ListFilters;
    stats: { available: number; cost: string; value: string; sold_month: string };
    statuses: Option[];
    categories: Option[];
    cashRegister: OpenCashRegister;
}

export default function InventoryIndex({ items, filters, stats, statuses, categories, cashRegister }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const applyFilters = useFilters('admin.inventory.index', filters);
    const [selected, setSelected] = useState<InventoryRow[]>([]);
    const [selling, setSelling] = useState(false);
    const [pricing, setPricing] = useState<InventoryRow | null>(null);
    const isAvailableView = (filters.status ?? 'available') === 'available';

    const toggle = (item: InventoryRow) =>
        setSelected((current) => (current.some((i) => i.code === item.code) ? current.filter((i) => i.code !== item.code) : [...current, item]));

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Inventario" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Boxes}
                    title="Inventario y ventas"
                    description="Consultá las prendas que pasaron a inventario y registrá sus ventas."
                    actions={
                        can('inventario.crear') &&
                        selected.length > 0 && (
                            <Button className="btn-brand" onClick={() => setSelling(true)} disabled={!cashRegister}>
                                <ShoppingCart /> Vender {selected.length} · {money(sumMoney(selected.map((i) => i.sale_price)))}
                            </Button>
                        )
                    }
                />

                <ErrorsAlert keys={['cash_register', 'items', 'discount']} />
                {!cashRegister && can('inventario.crear') && <NoCashRegisterNotice action="vender" />}

                <StatGrid>
                    <StatCard icon={Boxes} label="Disponibles" value={stats.available} />
                    <StatCard icon={Tag} label="Costo en inventario" value={moneyShort(stats.cost)} tone="slate" />
                    <StatCard icon={Gem} label="Valor de venta" value={moneyShort(stats.value)} tone="violet" />
                    <StatCard icon={TrendingUp} label="Vendido este mes" value={moneyShort(stats.sold_month)} tone="green" colorValue />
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
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                {isAvailableView && can('inventario.crear') && <Th className="w-10" />}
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
                                {isAvailableView && can('inventario.crear') && (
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
                                            <ActionButton icon={Pencil} label="Cambiar precio" tone="warning" onClick={() => setPricing(item)} />
                                        )}
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {items.data.length === 0 && (
                            <EmptyRow colSpan={isAvailableView && can('inventario.crear') ? 8 : 7} text="No hay artículos." />
                        )}
                    </DataTable>
                    <Pagination paginator={items} itemName="artículos" />
                </div>
            </div>

            <SellDialog
                open={selling}
                onClose={() => setSelling(false)}
                items={selected}
                onSold={() => {
                    setSelected([]);
                    setSelling(false);
                }}
            />
            <PriceDialog item={pricing} onClose={() => setPricing(null)} />
        </AdminLayout>
    );
}

function SellDialog({ open, onClose, items, onSold }: { open: boolean; onClose: () => void; items: InventoryRow[]; onSold: () => void }) {
    const { data, setData, post, processing, errors, reset, clearErrors, transform } = useForm({
        buyer_name: '',
        discount: '',
        notes: '',
        ...EMPTY_PAYMENT,
    });

    useEffect(() => {
        if (open) {
            reset();
            clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const subtotal = sumMoney(items.map((i) => i.sale_price));
    const total = Math.max(0, subtotal - toNumber(data.discount));

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        transform((d) => ({ ...d, items: items.map((i) => i.code) }));
        post(route('admin.sales.store'), { preserveScroll: true, onSuccess: onSold });
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Venta al contado</DialogTitle>
                        <DialogDescription>Se cobra en tu caja: efectivo, QR o mixto.</DialogDescription>
                    </DialogHeader>
                    <ErrorsAlert keys={['cash_register', 'items', 'discount']} />
                    <div className="divide-y rounded-lg border">
                        {items.map((item) => (
                            <div key={item.code} className="flex justify-between px-3 py-2 text-sm">
                                <span className="truncate">{item.name}</span>
                                <span className="num shrink-0">{money(item.sale_price)}</span>
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Field label="Comprador (opcional)" error={errors.buyer_name}>
                            <Input value={data.buyer_name} onChange={(e) => setData('buyer_name', e.target.value)} />
                        </Field>
                        <Field label="Descuento (Bs)" error={errors.discount}>
                            <Input
                                type="number"
                                step="0.01"
                                min={0}
                                value={data.discount}
                                onChange={(e) => setData('discount', e.target.value)}
                                className="num"
                            />
                        </Field>
                    </div>
                    <Field label="Nota (opcional)" error={errors.notes}>
                        <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} className="min-h-[56px]" />
                    </Field>
                    <div className="bg-muted/50 flex items-center justify-between rounded-lg p-3">
                        <span className="text-sm">Total</span>
                        <span className="font-display num text-2xl font-bold">{money(total)}</span>
                    </div>
                    <PaymentMethodField total={total} value={data} onChange={(payment) => setData((d) => ({ ...d, ...payment }))} errors={errors} />
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" variant="success" disabled={processing || items.length === 0 || paymentProblem(data, total) !== null}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Cobrar {money(total)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function PriceDialog({ item, onClose }: { item: InventoryRow | null; onClose: () => void }) {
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
        if (item && data.sale_price && !processing) put(route('admin.inventory.update', item.code), { preserveScroll: true, onSuccess: onClose });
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
