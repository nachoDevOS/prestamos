import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ErrorsAlert } from '@/components/admin/common/errors-alert';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { KindIcon } from '@/components/admin/lending/kind-icon';
import { PrintPawnContract } from '@/components/admin/lending/print-pawn-contract';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import { useIsMobile } from '@/hooks/use-mobile';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { money, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem, type Paginated } from '@/types';
import { type ListFilters, type Option, type PawnRow } from '@/types/admin/lending';
import { Head, Link, router } from '@inertiajs/react';
import { ChevronRight, ClockAlert, Eye, FileDown, Gem, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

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
    statuses: Option[];
    categories: Option[];
}

export default function PawnsIndex({ pawns, filters, statuses, categories }: Props) {
    const can = useCan();
    const mobile = useIsMobile();
    const [removing, setRemoving] = useState<PawnRow | null>(null);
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
                    className="max-md:flex-row max-md:items-center max-md:justify-between"
                    description={!mobile && 'Registrá las prendas y revisá cada pendiente antes de desembolsar.'}
                    actions={
                        can('empenos.crear') && (
                            <Button className="btn-brand max-md:h-11" asChild>
                                <Link href={route('admin.pawns.create')}>
                                    <Plus /> Nuevo empeño
                                </Link>
                            </Button>
                        )
                    }
                />

                <ErrorsAlert />
                <div className="surface overflow-hidden rounded-xl max-md:[&_nav]:flex-wrap max-md:[&_nav]:justify-center max-md:[&_nav>a]:size-11">
                    <TableToolbar
                        filtersBySearch
                        mobileFilterCount={[filters.status, filters.category].filter(Boolean).length}
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder={mobile ? 'Buscar…' : 'Nº, código, CI, cliente o prenda'}
                    >
                        <SimpleSelect
                            className="w-44"
                            options={statuses}
                            value={filters.status}
                            onChange={(status) => applyFilters({ status })}
                            allLabel="Todos los estados"
                        />
                        <SimpleSelect
                            className="w-52"
                            options={categories}
                            value={filters.category}
                            onChange={(category) => applyFilters({ category })}
                            allLabel="Todas las categorías"
                        />
                    </TableToolbar>

                    {mobile && pawns.data.length > 0 ? (
                        <ul className="divide-y">
                            {pawns.data.map((pawn) => (
                                <MobilePawn key={pawn.code} pawn={pawn} onRemove={() => setRemoving(pawn)} />
                            ))}
                        </ul>
                    ) : (
                        <DataTable
                            className="md:[&_thead]:bg-primary/5 md:[&_thead]:text-foreground/75 md:dark:[&_thead]:bg-muted/60 @container md:[&_table]:min-w-[60rem] md:[&_td:not([data-empty])]:py-2 md:[&_th]:py-3"
                            head={
                                <>
                                    <Th className="pl-4">
                                        Código<span className="sr-only"> de empeño y estado</span>
                                    </Th>
                                    <Th>Cliente</Th>
                                    <Th>Prendas</Th>
                                    <Th align="right">Capital</Th>
                                    <Th align="right">
                                        Interés<span className="md:@max-5xl:sr-only"> a la fecha</span>
                                    </Th>
                                    <Th className="pl-4 @6xl:pl-6">Fecha límite</Th>
                                    <Th align="right" className="w-px pr-4">
                                        Acciones
                                    </Th>
                                </>
                            }
                        >
                            {pawns.data.map((pawn) => (
                                <tr key={pawn.code} className="focus-within:bg-primary/5">
                                    <Td className="pl-4">
                                        <div className="flex flex-wrap items-center justify-between gap-1 md:flex-col md:items-start">
                                            <Link
                                                href={route('admin.pawns.show', pawn.code)}
                                                aria-label={pawn.number ?? `Solicitud ${pawn.code}`}
                                                className="text-foreground font-mono font-semibold whitespace-nowrap hover:underline"
                                            >
                                                {pawn.number ?? (
                                                    <span className="space-x-1 text-xs">
                                                        {pawn.code.match(/.{1,4}/g)?.map((group, index) => <span key={index}>{group}</span>)}
                                                    </span>
                                                )}
                                            </Link>
                                            <ToneBadge
                                                tone={pawn.status_tone}
                                                dot
                                                className="text-muted-foreground dark:text-muted-foreground bg-transparent p-0 font-normal ring-0 dark:bg-transparent"
                                            >
                                                {pawn.status_label}
                                            </ToneBadge>
                                        </div>
                                    </Td>
                                    <Td className="md:w-1/5 md:max-w-0 md:min-w-40">
                                        {pawn.customer ? (
                                            <div className="flex min-w-0 items-center gap-2.5 max-md:max-w-[70%]">
                                                <CustomerAvatar
                                                    name={pawn.customer.full_name}
                                                    src={imageUrl(pawn.customer.photo_thumb)}
                                                    className="size-8"
                                                />
                                                <div className="min-w-0">
                                                    <p className="wrap-anywhere font-semibold md:truncate" title={pawn.customer.full_name}>
                                                        {pawn.customer.full_name}
                                                    </p>
                                                    <p className="text-muted-foreground text-xs">CI {pawn.customer.document}</p>
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground">—</span>
                                        )}
                                    </Td>
                                    <Td className="md:w-1/5 md:max-w-0 md:min-w-48">
                                        <div className="flex min-w-0 items-center gap-2 max-md:max-w-[70%]">
                                            <div className="flex max-w-7 shrink-0 flex-wrap gap-1 @6xl:max-w-16">
                                                {pawn.categories.map((kind) => (
                                                    <KindIcon key={kind} kind={kind} />
                                                ))}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="wrap-anywhere line-clamp-2 font-medium md:block md:truncate" title={pawn.items_summary}>
                                                    {pawn.items_summary}
                                                </p>
                                                <p className="text-muted-foreground num text-xs md:whitespace-nowrap">
                                                    Avalúo {money(pawn.appraised_total)}
                                                </p>
                                            </div>
                                        </div>
                                    </Td>
                                    <Td align="right">
                                        <p className="text-sm font-semibold">
                                            {money(pawn.status === 'pending' ? pawn.principal : pawn.principal_balance)}
                                        </p>
                                        {pawn.status === 'pending' ? (
                                            <p className="text-muted-foreground text-xs">Propuesto</p>
                                        ) : (
                                            toNumber(pawn.principal_balance) !== toNumber(pawn.principal) && (
                                                <p className="text-muted-foreground text-xs">de {money(pawn.principal)}</p>
                                            )
                                        )}
                                    </Td>
                                    <Td align="right">
                                        {pawn.status === 'active' ? (
                                            <>
                                                <p className="font-medium">{money(pawn.interest_due)}</p>
                                                <p className="text-muted-foreground text-xs">
                                                    {pawn.months_due} mes{pawn.months_due === 1 ? '' : 'es'}
                                                </p>
                                            </>
                                        ) : (
                                            <span className="text-muted-foreground">—</span>
                                        )}
                                    </Td>
                                    <Td className="num pl-4 whitespace-nowrap @6xl:pl-6">
                                        <p className={pawn.due_date ? 'font-medium' : 'text-muted-foreground'}>{formatDay(pawn.due_date)}</p>
                                        {pawn.status === 'active' && pawn.days_to_due !== null && <DueLabel days={pawn.days_to_due} />}
                                        {pawn.is_expired && <ToneBadge tone="red">Para inventario</ToneBadge>}
                                    </Td>
                                    <Td align="right" className="pr-4">
                                        <RowActions>
                                            <ActionButton
                                                icon={Eye}
                                                label="Ver empeño"
                                                onClick={() => router.visit(route('admin.pawns.show', pawn.code))}
                                            />
                                            {pawn.status === 'pending' ? (
                                                <>
                                                    {can('empenos.editar') && (
                                                        <ActionButton
                                                            icon={Pencil}
                                                            tone="warning"
                                                            label="Editar pendiente"
                                                            onClick={() => router.visit(route('admin.pawns.edit', pawn.code))}
                                                        />
                                                    )}
                                                    {can('empenos.eliminar') && (
                                                        <ActionButton
                                                            icon={Trash2}
                                                            tone="danger"
                                                            label="Eliminar pendiente"
                                                            onClick={() => setRemoving(pawn)}
                                                        />
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    <PrintPawnContract code={pawn.code} compact />
                                                    <ActionButton
                                                        icon={FileDown}
                                                        label="Descargar contrato PDF"
                                                        tone="download"
                                                        onClick={() =>
                                                            window.location.assign(route('admin.pawns.contract', { pawn: pawn.code, download: 1 }))
                                                        }
                                                    />
                                                </>
                                            )}
                                        </RowActions>
                                    </Td>
                                </tr>
                            ))}
                            {pawns.data.length === 0 && (
                                <EmptyRow colSpan={7} text={hasFilters ? 'No hay empeños con esos filtros.' : 'Todavía no hay empeños.'} />
                            )}
                        </DataTable>
                    )}

                    <Pagination paginator={pawns} itemName="empeños" />
                </div>
            </div>
            {removing && (
                <ConfirmDialog
                    open
                    title="¿Eliminar el pendiente?"
                    destructive
                    confirmLabel="Eliminar"
                    description={removing.code + ' · ' + removing.customer?.full_name + ' · ' + money(removing.principal)}
                    onClose={() => setRemoving(null)}
                    onConfirm={(done) =>
                        router.delete(route('admin.pawns.destroy', removing.code), {
                            data: { draft_version: removing.draft_version },
                            onFinish: done,
                        })
                    }
                />
            )}
        </AdminLayout>
    );
}

function MobilePawn({ pawn, onRemove }: { pawn: PawnRow; onRemove: () => void }) {
    const can = useCan();
    const pending = pawn.status === 'pending';
    const active = pawn.status === 'active';
    const show = route('admin.pawns.show', pawn.code);
    return (
        <li className="p-3">
            <Link href={show} className="active:bg-muted block rounded-lg text-sm">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{pawn.number ?? pawn.code.match(/.{1,4}/g)?.join(' ')}</span>
                    <ToneBadge dot tone={pawn.is_expired ? 'red' : pawn.status_tone}>
                        {pawn.is_expired ? 'Para inventario' : pawn.status_label}
                    </ToneBadge>
                </div>
                <div className="my-2.5 flex items-center gap-2.5">
                    <KindIcon kind={pawn.categories[0] ?? 'other'} className="size-10 rounded-xl [&_svg]:size-5" />
                    <div className="min-w-0 flex-1">
                        <p className="wrap-anywhere text-base leading-tight font-semibold">{pawn.customer?.full_name ?? 'Sin cliente'}</p>
                        <p className="text-muted-foreground wrap-anywhere mt-0.5 line-clamp-2">{pawn.items_summary}</p>
                        {pawn.customer?.document && <p className="text-muted-foreground text-xs">CI {pawn.customer.document}</p>}
                    </div>
                    <ChevronRight className="text-muted-foreground size-5 shrink-0" />
                </div>
                <dl className="grid grid-cols-2 gap-2">
                    <div>
                        <dt className="text-muted-foreground text-xs">{pending ? 'Propuesto' : active ? 'Capital pendiente' : 'Capital prestado'}</dt>
                        <dd className="num wrap-anywhere text-base font-semibold">{money(active ? pawn.principal_balance : pawn.principal)}</dd>
                    </div>
                    <div className="text-right">
                        <dt className="text-muted-foreground text-xs">{active ? 'Interés a la fecha' : 'Avalúo'}</dt>
                        <dd className="num wrap-anywhere text-base font-semibold">{money(active ? pawn.interest_due : pawn.appraised_total)}</dd>
                    </div>
                </dl>
                {active && pawn.due_date && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="text-muted-foreground">Límite · {formatDay(pawn.due_date)}</span>
                        {pawn.days_to_due !== null && <DueLabel days={pawn.days_to_due} />}
                    </div>
                )}
            </Link>
            <div className="mt-3 flex flex-wrap gap-2 [&>a]:h-11 [&>a]:flex-1 [&>a]:px-2 [&>button]:h-11 [&>button]:flex-1 [&>button]:px-2 [&>button]:text-[13px]">
                <Button variant="secondary" asChild>
                    <Link href={show}>
                        <Eye /> Ver
                    </Link>
                </Button>
                {pending ? (
                    <>
                        {can('empenos.editar') && (
                            <Button variant="editar" asChild>
                                <Link href={route('admin.pawns.edit', pawn.code)}>
                                    <Pencil /> Editar
                                </Link>
                            </Button>
                        )}
                        {can('empenos.eliminar') && (
                            <Button variant="eliminar" onClick={onRemove}>
                                <Trash2 /> Eliminar
                            </Button>
                        )}
                    </>
                ) : (
                    <>
                        <PrintPawnContract code={pawn.code} />
                        <Button variant="outline" asChild>
                            <a href={route('admin.pawns.contract', { pawn: pawn.code, download: 1 })} aria-label="Descargar contrato PDF">
                                <FileDown /> PDF
                            </a>
                        </Button>
                    </>
                )}
            </div>
        </li>
    );
}

function DueLabel({ days }: { days: number }) {
    const unit = Math.abs(days) === 1 ? 'día' : 'días';

    if (days < 0) {
        return (
            <p className="flex items-center justify-end gap-1 text-xs font-medium text-rose-700 md:justify-start dark:text-rose-400">
                <ClockAlert className="size-3.5" aria-hidden="true" />
                Venció hace {-days} {unit}
            </p>
        );
    }

    return (
        <p className={days <= 7 ? 'text-xs font-medium text-amber-800 dark:text-amber-400' : 'text-muted-foreground text-xs'}>
            {days === 0 ? 'Vence hoy' : `En ${days} ${unit}`}
        </p>
    );
}
