import { PageHeader } from '@/components/admin/common/page-header';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ToneBadge, type BadgeTone } from '@/components/admin/common/tone-badge';
import { CollectionChart, type DailyTotal } from '@/components/admin/dashboard/collection-chart';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { RouteTag } from '@/components/admin/lending/route-tag';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime, formatDay, greeting } from '@/lib/format';
import { money, moneyShort, sumMoney } from '@/lib/money';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Banknote,
    Bike,
    ClipboardCheck,
    Eye,
    Gem,
    HandCoins,
    LayoutGrid,
    Plus,
    TrendingUp,
    Vault,
    Wallet,
} from 'lucide-react';

/*
 * PÁGINA: Dashboard  (ruta /dashboard)
 * Props: app/Http/Controllers/Admin/DashboardController.php. Cartera, cobranza, mora, empeños y la caja del usuario.
 */

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Dashboard', href: '/dashboard' }];

interface Props {
    stats: {
        portfolio: string;
        active_loans: number;
        collected_today: string;
        placed_month: string;
        par: number;
        overdue_loans: number;
        pawn_capital: string;
        active_pawns: number;
    };
    daily: DailyTotal[];
    pending: { code: string; number: string; customer: string; principal: string; status_label: string; status_tone: BadgeTone }[];
    overdue: { code: string; number: string; customer: string; route: { name: string; color: string } | null; days_late: number; balance: string }[];
    pawnsDue: { code: string; number: string; customer: string; due_date: string; principal_balance: string }[];
    cashRegister: { code: string; number: string; balance: string; opened_at: string } | null;
}

export default function Dashboard({ stats, daily, pending, overdue, pawnsDue, cashRegister }: Props) {
    const { auth } = usePage<SharedData>().props;
    const can = useCan();
    const total14 = sumMoney(daily.map((d) => d.total));

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Dashboard" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={LayoutGrid}
                    title={`${greeting()}, ${auth.user.name.split(' ')[0]}`}
                    description="Así va el negocio hoy."
                    actions={
                        <>
                            {can('cobranza.ver') && (
                                <Button variant="outline" asChild>
                                    <Link href={route('field.index')}>
                                        <Bike /> App cobrador
                                    </Link>
                                </Button>
                            )}
                            {can('prestamos.crear') && (
                                <Button className="btn-brand" asChild>
                                    <Link href={route('admin.loans.create')}>
                                        <Plus /> Nuevo préstamo
                                    </Link>
                                </Button>
                            )}
                        </>
                    }
                />

                <StatGrid>
                    <StatCard
                        icon={Wallet}
                        label="Cartera por cobrar"
                        value={moneyShort(stats.portfolio)}
                        hint={`${stats.active_loans} préstamos vigentes`}
                    />
                    <StatCard
                        icon={Banknote}
                        label="Cobrado hoy"
                        value={moneyShort(stats.collected_today)}
                        hint="Préstamos y empeños"
                        tone="green"
                        colorValue
                    />
                    <StatCard
                        icon={AlertTriangle}
                        label="Mora (PAR)"
                        value={`${stats.par}%`}
                        hint={`${stats.overdue_loans} préstamos con cuotas vencidas`}
                        tone={stats.par > 10 ? 'red' : 'amber'}
                        colorValue
                    />
                    <StatCard
                        icon={Gem}
                        label="Capital en empeños"
                        value={moneyShort(stats.pawn_capital)}
                        hint={`${stats.active_pawns} vigentes`}
                        tone="violet"
                    />
                </StatGrid>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                    <Panel>
                        <PanelHeader
                            icon={TrendingUp}
                            title="Cobranza de los últimos 14 días"
                            description={`Total ${money(total14)} · colocado este mes ${money(stats.placed_month)}`}
                        />
                        <div className="p-4 pt-8">
                            <CollectionChart data={daily} />
                        </div>
                    </Panel>

                    <Panel>
                        <PanelHeader icon={Vault} title="Mi caja" />
                        {cashRegister ? (
                            <div className="p-4">
                                <p className="text-muted-foreground text-xs">
                                    Caja {cashRegister.number} · abierta {formatDateTime(cashRegister.opened_at)}
                                </p>
                                <p className="font-display num mt-1 text-3xl font-bold">{money(cashRegister.balance)}</p>
                                <Button variant="outline" className="mt-4 w-full" asChild>
                                    <Link href={route('admin.cash.show', cashRegister.code)}>
                                        Ver movimientos <ArrowRight />
                                    </Link>
                                </Button>
                            </div>
                        ) : (
                            <div className="text-muted-foreground p-4 text-sm">
                                No tienes una caja abierta.
                                {can('cajas.crear') && (
                                    <Button variant="outline" className="mt-3 w-full" asChild>
                                        <Link href={route('admin.cash.index')}>Abrir caja</Link>
                                    </Button>
                                )}
                            </div>
                        )}
                    </Panel>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Panel className="overflow-hidden">
                        <PanelHeader
                            icon={AlertTriangle}
                            title="Más atrasados"
                            aside={
                                can('prestamos.ver') && (
                                    <Link
                                        href={route('admin.loans.index', { status: 'overdue' })}
                                        className="text-primary text-xs font-medium hover:underline"
                                    >
                                        Ver todos
                                    </Link>
                                )
                            }
                        />
                        <ListRows
                            empty="Nadie en mora. ¡Bien!"
                            rows={overdue.map((loan) => ({
                                key: loan.code,
                                href: can('prestamos.ver') ? route('admin.loans.show', loan.code) : null,
                                title: loan.customer,
                                subtitle: loan.route ? <RouteTag name={loan.route.name} color={loan.route.color} /> : loan.number,
                                value: money(loan.balance),
                                badge: <ToneBadge tone="red">{loan.days_late} d</ToneBadge>,
                            }))}
                        />
                    </Panel>

                    <Panel className="overflow-hidden">
                        <PanelHeader
                            icon={ClipboardCheck}
                            title="Por aprobar / desembolsar"
                            aside={
                                can('prestamos.ver') && (
                                    <Link
                                        href={route('admin.loans.index', { status: 'requested' })}
                                        className="text-primary text-xs font-medium hover:underline"
                                    >
                                        Ver todos
                                    </Link>
                                )
                            }
                        />
                        <ListRows
                            empty="No hay solicitudes pendientes."
                            rows={pending.map((loan) => ({
                                key: loan.code,
                                href: can('prestamos.ver') ? route('admin.loans.show', loan.code) : null,
                                title: loan.customer,
                                subtitle: loan.number,
                                value: money(loan.principal),
                                badge: <ToneBadge tone={loan.status_tone}>{loan.status_label}</ToneBadge>,
                            }))}
                        />
                    </Panel>

                    <Panel className="overflow-hidden">
                        <PanelHeader
                            icon={HandCoins}
                            title="Empeños por vencer"
                            aside={
                                can('empenos.ver') && (
                                    <Link
                                        href={route('admin.pawns.index', { status: 'due_soon' })}
                                        className="text-primary text-xs font-medium hover:underline"
                                    >
                                        Ver todos
                                    </Link>
                                )
                            }
                        />
                        <ListRows
                            empty="Ningún empeño vence esta semana."
                            rows={pawnsDue.map((pawn) => ({
                                key: pawn.code,
                                href: can('empenos.ver') ? route('admin.pawns.show', pawn.code) : null,
                                title: pawn.customer,
                                subtitle: `${pawn.number} · vence ${formatDay(pawn.due_date)}`,
                                value: money(pawn.principal_balance),
                            }))}
                        />
                    </Panel>
                </div>
            </div>
        </AdminLayout>
    );
}

function ListRows({
    rows,
    empty,
}: {
    rows: { key: string; href: string | null; title: string; subtitle: React.ReactNode; value: string; badge?: React.ReactNode }[];
    empty: string;
}) {
    if (rows.length === 0) return <p className="text-muted-foreground p-6 text-center text-sm">{empty}</p>;

    return (
        <div className="divide-y">
            {rows.map((row) => {
                const content = (
                    <>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{row.title}</p>
                            <div className="text-muted-foreground truncate text-xs">{row.subtitle}</div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="num text-sm font-semibold">{row.value}</span>
                            {row.badge}
                        </div>
                    </>
                );
                if (!row.href)
                    return (
                        <div key={row.key} className="flex items-center gap-3 px-4 py-3">
                            {content}
                        </div>
                    );
                return (
                    <Link key={row.key} href={row.href} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3">
                        {content}
                        <span className="btn-icon btn-icon-primary" aria-hidden="true">
                            <Eye />
                        </span>
                    </Link>
                );
            })}
        </div>
    );
}
