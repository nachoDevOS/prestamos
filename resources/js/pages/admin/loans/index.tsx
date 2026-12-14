import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { RowActions, ViewLink } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { ProgressBar } from '@/components/admin/lending/progress-bar';
import { RouteTag } from '@/components/admin/lending/route-tag';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money, moneyShort } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type LoanRow, type Option } from '@/types/admin/lending';
import { Head, Link } from '@inertiajs/react';
import { AlertTriangle, Banknote, ClipboardCheck, HandCoins, Plus, Wallet } from 'lucide-react';

/*
 * PÁGINA: Préstamos  (ruta /admin/loans, permiso prestamos.ver)
 * Props: app/Http/Controllers/Admin/LoanController.php -> index()
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/admin/loans' },
    { title: 'Lista', href: '/admin/loans' },
];

interface Props {
    loans: Paginated<LoanRow>;
    filters: ListFilters;
    stats: { portfolio: string; active: number; overdue: number; pending: number; collected_today: string };
    statuses: Option[];
    routes: Option[];
    products: Option[];
}

export default function LoansIndex({ loans, filters, stats, statuses, routes, products }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const applyFilters = useFilters('admin.loans.index', filters);
    const hasFilters = Boolean(filters.search || filters.status || filters.route || filters.product);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Préstamos" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={HandCoins}
                    title="Préstamos"
                    description="Solicitudes, préstamos vigentes, mora y cobros."
                    actions={
                        can('prestamos.crear') && (
                            <Button className="btn-brand" asChild>
                                <Link href={route('admin.loans.create')}>
                                    <Plus /> Nueva solicitud
                                </Link>
                            </Button>
                        )
                    }
                />

                <StatGrid>
                    <StatCard
                        icon={Wallet}
                        label="Cartera por cobrar"
                        value={moneyShort(stats.portfolio)}
                        hint={`${stats.active} préstamos vigentes`}
                    />
                    <StatCard
                        icon={AlertTriangle}
                        label="En mora"
                        value={stats.overdue}
                        hint="Con cuotas vencidas"
                        tone="red"
                        colorValue={stats.overdue > 0}
                        onClick={() => applyFilters({ status: 'overdue' })}
                    />
                    <StatCard
                        icon={ClipboardCheck}
                        label="Por aprobar / desembolsar"
                        value={stats.pending}
                        tone="amber"
                        onClick={() => applyFilters({ status: 'requested' })}
                    />
                    <StatCard icon={Banknote} label="Cobrado hoy" value={moneyShort(stats.collected_today)} tone="green" colorValue />
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="N° de préstamo, cliente o CI…"
                    >
                        <SimpleSelect
                            className="w-40"
                            options={statuses}
                            value={filters.status}
                            onChange={(status) => applyFilters({ status })}
                            allLabel="Todos los estados"
                        />
                        <SimpleSelect
                            className="w-40"
                            options={routes}
                            value={filters.route}
                            onChange={(route) => applyFilters({ route })}
                            allLabel="Todas las rutas"
                        />
                        <SimpleSelect
                            className="w-44"
                            options={products}
                            value={filters.product}
                            onChange={(product) => applyFilters({ product })}
                            allLabel="Todos los tipos"
                        />
                    </TableToolbar>

                    <DataTable
                        head={
                            <>
                                <Th>Préstamo</Th>
                                <Th>Cliente</Th>
                                <Th className="hidden md:table-cell">Ruta</Th>
                                <Th align="right">Monto</Th>
                                <Th align="right">Saldo</Th>
                                <Th className="hidden lg:table-cell">Avance</Th>
                                <Th>Estado</Th>
                                <Th align="right" className="w-px">
                                    Acciones
                                </Th>
                            </>
                        }
                    >
                        {loans.data.map((loan) => (
                            <tr key={loan.code}>
                                <Td>
                                    <Link
                                        href={route('admin.loans.show', loan.code)}
                                        className="text-primary font-mono font-semibold hover:underline"
                                    >
                                        {loan.number}
                                    </Link>
                                    <p className="text-muted-foreground text-xs">
                                        {loan.product} · {loan.installments_label}
                                    </p>
                                </Td>
                                <Td>
                                    {loan.customer && (
                                        <Link href={route('admin.customers.show', loan.customer.code)} className="group flex items-center gap-2.5">
                                            <CustomerAvatar
                                                name={loan.customer.full_name}
                                                src={imageUrl(loan.customer.photo_thumb)}
                                                className="size-8"
                                            />
                                            <div className="min-w-0">
                                                <p className="truncate font-medium group-hover:underline">{loan.customer.full_name}</p>
                                                <p className="text-muted-foreground text-xs">CI {loan.customer.document}</p>
                                            </div>
                                        </Link>
                                    )}
                                </Td>
                                <Td className="hidden md:table-cell">
                                    {loan.route ? (
                                        <RouteTag name={loan.route.name} color={loan.route.color} />
                                    ) : (
                                        <span className="text-muted-foreground">—</span>
                                    )}
                                </Td>
                                <Td align="right">{money(loan.principal)}</Td>
                                <Td align="right" className="font-semibold">
                                    {money(loan.balance)}
                                </Td>
                                <Td className="hidden w-40 lg:table-cell">
                                    <ProgressBar value={loan.progress} />
                                </Td>
                                <Td>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <ToneBadge tone={loan.status_tone} dot>
                                            {loan.status_label}
                                        </ToneBadge>
                                        {loan.days_late > 0 && (
                                            <ToneBadge tone="red">
                                                {loan.days_late} d mora · {loan.overdue_count} cuota{loan.overdue_count === 1 ? '' : 's'}
                                            </ToneBadge>
                                        )}
                                    </div>
                                </Td>
                                <Td align="right">
                                    <RowActions>
                                        <ViewLink label="Ver préstamo" href={route('admin.loans.show', loan.code)} />
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {loans.data.length === 0 && (
                            <EmptyRow colSpan={8} text={hasFilters ? 'No hay préstamos con esos filtros.' : 'Todavía no hay préstamos.'} />
                        )}
                    </DataTable>

                    <Pagination paginator={loans} itemName="préstamos" />
                </div>
            </div>
        </AdminLayout>
    );
}
