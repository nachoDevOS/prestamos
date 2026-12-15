import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDate } from '@/lib/format';
import { money } from '@/lib/money';
import { type Paginated } from '@/types';
import { type ListFilters, type SaleRow } from '@/types/admin/lending';
import { Head, Link } from '@inertiajs/react';
import { Banknote, Printer, Receipt, ShoppingCart, TrendingUp } from 'lucide-react';

interface Props {
    sales: Paginated<SaleRow>;
    filters: ListFilters & { from?: string; to?: string };
    stats: { today_count: number; today_total: string; month_total: string };
}

export default function SalesIndex({ sales, filters, stats }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.sales.index', filters);
    return (
        <AdminLayout breadcrumbs={[{ title: 'Historial de ventas', href: route('admin.sales.index') }]}>
            <Head title="Historial de ventas" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Receipt}
                    title="Historial de ventas"
                    actions={
                        can('ventas.crear') && (
                            <Button asChild className="btn-brand">
                                <Link href={route('admin.pos')}>
                                    <ShoppingCart /> Nueva venta
                                </Link>
                            </Button>
                        )
                    }
                />
                <StatGrid cols={3}>
                    <StatCard icon={Receipt} label="Ventas de hoy" value={stats.today_count} />
                    <StatCard icon={Banknote} label="Total de hoy" value={money(stats.today_total)} tone="green" colorValue />
                    <StatCard
                        icon={TrendingUp}
                        label="Total del mes"
                        value={money(stats.month_total)}
                        tone="violet"
                        className="col-span-2 xl:col-span-1"
                    />
                </StatGrid>
                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="N° de venta, comprador o artículo…"
                        mobileFilterCount={[filters.from, filters.to].filter(Boolean).length}
                    >
                        <label className="text-muted-foreground flex items-center gap-2 text-xs">
                            Desde
                            <Input
                                type="date"
                                className="text-foreground w-auto"
                                value={filters.from ?? ''}
                                max={filters.to}
                                onChange={(e) => applyFilters({ from: e.target.value })}
                            />
                        </label>
                        <label className="text-muted-foreground flex items-center gap-2 text-xs">
                            Hasta
                            <Input
                                type="date"
                                className="text-foreground w-auto"
                                value={filters.to ?? ''}
                                min={filters.from}
                                onChange={(e) => applyFilters({ to: e.target.value })}
                            />
                        </label>
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                <Th>N° venta</Th>
                                <Th>Fecha y hora</Th>
                                <Th>Cliente</Th>
                                <Th>Artículos</Th>
                                <Th>Forma de pago</Th>
                                <Th align="right">Total</Th>
                                <Th>Vendedor</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {sales.data.map((sale) => (
                            <tr key={sale.code}>
                                <Td className="font-mono font-semibold">{sale.number}</Td>
                                <Td>{formatDate(sale.sold_at, { dateStyle: 'short', timeStyle: 'short' })}</Td>
                                <Td className="max-w-64 break-words">{sale.buyer_name ?? 'Venta al público'}</Td>
                                <Td>
                                    <div className="flex min-w-0 items-center gap-2">
                                        <ToneBadge tone="blue">{sale.item_count}</ToneBadge>
                                        <span className="line-clamp-2 max-w-60 break-words">
                                            {sale.item_names.join(', ')}
                                            {sale.item_count > sale.item_names.length && '…'}
                                        </span>
                                    </div>
                                </Td>
                                <Td>{sale.method}</Td>
                                <Td align="right" className="font-semibold">
                                    {money(sale.total)}
                                </Td>
                                <Td>{sale.seller ?? '—'}</Td>
                                <Td align="right">
                                    <Button asChild variant="outline" size="sm">
                                        <a href={route('admin.sales.receipt', sale.code)} target="_blank" rel="noreferrer">
                                            <Printer /> Recibo
                                        </a>
                                    </Button>
                                </Td>
                            </tr>
                        ))}
                        {!sales.data.length && <EmptyRow colSpan={8} text="No hay ventas para estos filtros." />}
                    </DataTable>
                    <Pagination paginator={sales} itemName="ventas" />
                </div>
            </div>
        </AdminLayout>
    );
}
