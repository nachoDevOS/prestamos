import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { KindIcon } from '@/components/admin/lending/kind-icon';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { money, moneyShort, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type Option, type PawnRow } from '@/types/admin/lending';
import { Head, Link } from '@inertiajs/react';
import { AlarmClock, Gavel, Gem, Plus, Vault } from 'lucide-react';

/*
 * PÁGINA: Empeños  (ruta /admin/pawns, permiso empenos.ver)
 * Props: app/Http/Controllers/Admin/PawnController.php -> index()
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Empeños', href: '/admin/pawns' },
    { title: 'Lista', href: '/admin/pawns' },
];

interface Props {
    pawns: Paginated<PawnRow>;
    filters: ListFilters;
    stats: { active: number; capital: string; due_soon: number; expired: number };
    statuses: Option[];
    categories: Option[];
}

export default function PawnsIndex({ pawns, filters, stats, statuses, categories }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const applyFilters = useFilters('admin.pawns.index', filters);
    const hasFilters = Boolean(filters.search || filters.status || filters.category);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Empeños" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Gem}
                    title="Empeños"
                    description="Prendas en custodia: joyas, artículos y vehículos. Interés mensual sobre el capital."
                    actions={
                        can('empenos.crear') && (
                            <Button className="btn-brand" asChild>
                                <Link href={route('admin.pawns.create')}>
                                    <Plus /> Nuevo empeño
                                </Link>
                            </Button>
                        )
                    }
                />

                <StatGrid>
                    <StatCard icon={Vault} label="Empeños vigentes" value={stats.active} onClick={() => applyFilters({ status: 'active' })} />
                    <StatCard icon={Gem} label="Capital prestado" value={moneyShort(stats.capital)} tone="violet" />
                    <StatCard
                        icon={AlarmClock}
                        label="Vencen en 7 días"
                        value={stats.due_soon}
                        tone="amber"
                        onClick={() => applyFilters({ status: 'due_soon' })}
                    />
                    <StatCard
                        icon={Gavel}
                        label="Para adjudicar"
                        value={stats.expired}
                        hint="Pasó la fecha límite y la gracia"
                        tone="red"
                        colorValue={stats.expired > 0}
                        onClick={() => applyFilters({ status: 'expired' })}
                    />
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="N° de empeño, cliente, CI o prenda…"
                    >
                        <SimpleSelect
                            className="w-44"
                            options={statuses}
                            value={filters.status}
                            onChange={(status) => applyFilters({ status })}
                            allLabel="Todos los estados"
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
                                <Th>Empeño</Th>
                                <Th>Cliente</Th>
                                <Th className="hidden md:table-cell">Prendas</Th>
                                <Th align="right">Capital</Th>
                                <Th align="right">Interés a la fecha</Th>
                                <Th>Fecha límite</Th>
                                <Th>Estado</Th>
                            </>
                        }
                    >
                        {pawns.data.map((pawn) => (
                            <tr key={pawn.code}>
                                <Td>
                                    <Link
                                        href={route('admin.pawns.show', pawn.code)}
                                        className="text-primary font-mono font-semibold hover:underline"
                                    >
                                        {pawn.number}
                                    </Link>
                                    <p className="text-muted-foreground text-xs">Avalúo {money(pawn.appraised_total)}</p>
                                </Td>
                                <Td>
                                    {pawn.customer && (
                                        <div className="flex items-center gap-2.5">
                                            <CustomerAvatar
                                                name={pawn.customer.full_name}
                                                src={imageUrl(pawn.customer.photo_thumb)}
                                                className="size-8"
                                            />
                                            <div className="min-w-0">
                                                <p className="truncate font-medium">{pawn.customer.full_name}</p>
                                                <p className="text-muted-foreground text-xs">CI {pawn.customer.document}</p>
                                            </div>
                                        </div>
                                    )}
                                </Td>
                                <Td className="hidden max-w-64 md:table-cell">
                                    <div className="flex items-center gap-2">
                                        {pawn.categories.map((kind) => (
                                            <KindIcon key={kind} kind={kind} />
                                        ))}
                                        <span className="truncate">{pawn.items_summary}</span>
                                    </div>
                                </Td>
                                <Td align="right">
                                    <p className="font-semibold">{money(pawn.principal_balance)}</p>
                                    {toNumber(pawn.principal_balance) !== toNumber(pawn.principal) && (
                                        <p className="text-muted-foreground text-xs">de {money(pawn.principal)}</p>
                                    )}
                                </Td>
                                <Td align="right">
                                    {pawn.status === 'active' ? (
                                        <>
                                            <p>{money(pawn.interest_due)}</p>
                                            <p className="text-muted-foreground text-xs">
                                                {pawn.months_due} mes{pawn.months_due === 1 ? '' : 'es'}
                                            </p>
                                        </>
                                    ) : (
                                        '—'
                                    )}
                                </Td>
                                <Td className="whitespace-nowrap">
                                    <p>{formatDay(pawn.due_date)}</p>
                                    {pawn.status === 'active' && pawn.days_to_due !== null && (
                                        <p
                                            className={
                                                pawn.days_to_due < 0
                                                    ? 'text-xs text-rose-600'
                                                    : pawn.days_to_due <= 7
                                                      ? 'text-xs text-amber-600'
                                                      : 'text-muted-foreground text-xs'
                                            }
                                        >
                                            {pawn.days_to_due < 0
                                                ? `Vencido hace ${-pawn.days_to_due} d`
                                                : pawn.days_to_due === 0
                                                  ? 'Vence hoy'
                                                  : `En ${pawn.days_to_due} d`}
                                        </p>
                                    )}
                                </Td>
                                <Td>
                                    <div className="flex flex-wrap gap-1.5">
                                        <ToneBadge tone={pawn.status_tone} dot>
                                            {pawn.status_label}
                                        </ToneBadge>
                                        {pawn.is_expired && <ToneBadge tone="red">Para adjudicar</ToneBadge>}
                                    </div>
                                </Td>
                            </tr>
                        ))}
                        {pawns.data.length === 0 && (
                            <EmptyRow colSpan={7} text={hasFilters ? 'No hay empeños con esos filtros.' : 'Todavía no hay empeños.'} />
                        )}
                    </DataTable>

                    <Pagination paginator={pawns} itemName="empeños" />
                </div>
            </div>
        </AdminLayout>
    );
}
