import { PageHeader } from '@/components/admin/common/page-header';
import { PointsMap, type MapMarker, type MapPath } from '@/components/admin/common/points-map';
import { ViewLink } from '@/components/admin/common/row-actions';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDateTime, localToday, relativeTime } from '@/lib/format';
import { distance, money } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { BatteryMedium, Bike, Radar } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

/*
 * PÁGINA: Monitoreo de cobradores  (ruta /admin/monitor, permiso monitoreo.ver)
 * Props: MonitorController@index. Muestra dónde está cada cobrador, su recorrido y sus cobros / visitas del día.
 * Si es el día de hoy, se actualiza solo cada minuto.
 */

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Monitoreo', href: '/admin/monitor' }];
const REFRESH_MS = 60_000;

interface Collector {
    id: number;
    name: string;
    route: string;
    last: { lat: number; lng: number; at: string; battery: number | null; online: boolean } | null;
    trail: { lat: number; lng: number }[];
    payments: number;
    collected: string;
    visits: number;
}

interface FieldEvent {
    kind: 'payment' | 'visit';
    collector_id: number;
    lat: number | null;
    lng: number | null;
    at: string;
    title: string;
    detail: string;
    far: boolean;
    distance: number | null;
    loan_code: string;
}

interface Props {
    date: string;
    collectors: Collector[];
    events: FieldEvent[];
    geofence: number;
    googleMapsKey: string | null;
}

const initials = (name: string) =>
    name
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

export default function MonitorIndex({ date, collectors, events, geofence, googleMapsKey }: Props) {
    const can = useCan();
    const [focus, setFocus] = useState<number | null>(null);
    const isToday = date === localToday();

    // Actualización automática (solo hoy)
    useEffect(() => {
        if (!isToday) return;
        const timer = setInterval(() => router.reload({ only: ['collectors', 'events'] }), REFRESH_MS);
        return () => clearInterval(timer);
    }, [isToday]);

    const visible = useMemo(() => (focus ? collectors.filter((c) => c.id === focus) : collectors), [focus, collectors]);
    const visibleEvents = useMemo(() => (focus ? events.filter((e) => e.collector_id === focus) : events), [focus, events]);

    const markers = useMemo<MapMarker[]>(
        () => [
            ...visibleEvents
                .filter((e) => e.lat !== null && e.lng !== null)
                .map((e) => ({
                    lat: e.lat as number,
                    lng: e.lng as number,
                    title: `${e.title} · ${e.detail}`,
                    color: e.far ? '#e11d48' : e.kind === 'payment' ? '#16a34a' : '#2563eb',
                    label: e.kind === 'payment' ? '$' : 'V',
                    info: `${formatDateTime(e.at)}\nA ${distance(e.distance)} del cliente${e.far ? ' (lejos)' : ''}`,
                })),
            ...visible
                .filter((c) => c.last)
                .map((c) => ({
                    lat: c.last!.lat,
                    lng: c.last!.lng,
                    title: c.name,
                    color: c.last!.online ? c.route : '#94a3b8',
                    label: initials(c.name),
                    info: `${c.last!.online ? 'En línea' : 'Sin señal'} · ${relativeTime(c.last!.at)}\nCobró ${money(c.collected)} en ${c.payments} cobro(s)`,
                })),
        ],
        [visible, visibleEvents],
    );

    const paths = useMemo<MapPath[]>(() => visible.map((c) => ({ color: c.route, points: c.trail })), [visible]);

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Monitoreo" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Radar}
                    title="Monitoreo de cobradores"
                    description={`Ubicación, recorrido y gestiones del día. Rojo = registrado a más de ${geofence} m del cliente.`}
                    actions={
                        <Input
                            type="date"
                            value={date}
                            max={localToday()}
                            onChange={(e) =>
                                router.get(route('admin.monitor.index'), { date: e.target.value }, { preserveState: true, replace: true })
                            }
                            className="w-44"
                        />
                    }
                />

                <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                    <Panel className="overflow-hidden">
                        <PanelHeader icon={Bike} title="Cobradores" description={isToday ? 'Se actualiza cada minuto' : undefined} />
                        <div className="divide-y">
                            {collectors.map((collector) => (
                                <button
                                    key={collector.id}
                                    type="button"
                                    onClick={() => setFocus(focus === collector.id ? null : collector.id)}
                                    className={cn(
                                        'hover:bg-muted/50 flex w-full items-center gap-3 px-4 py-3 text-left',
                                        focus === collector.id && 'bg-muted',
                                    )}
                                >
                                    <span className="relative">
                                        <span
                                            className="flex size-10 items-center justify-center rounded-full text-xs font-bold text-white"
                                            style={{ backgroundColor: collector.route }}
                                        >
                                            {initials(collector.name)}
                                        </span>
                                        <span
                                            className={cn(
                                                'ring-card absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2',
                                                collector.last?.online ? 'bg-emerald-500' : 'bg-slate-400',
                                            )}
                                        />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">{collector.name}</p>
                                        <p className="text-muted-foreground text-xs">
                                            {collector.last ? relativeTime(collector.last.at) : 'Sin ubicación'}
                                            {collector.last?.battery !== null && collector.last?.battery !== undefined && (
                                                <>
                                                    {' · '}
                                                    <BatteryMedium className="inline size-3.5" /> {collector.last.battery}%
                                                </>
                                            )}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="num text-sm font-semibold">{money(collector.collected)}</p>
                                        <p className="text-muted-foreground text-xs">
                                            {collector.payments} cobros · {collector.visits} visitas
                                        </p>
                                    </div>
                                </button>
                            ))}
                            {collectors.length === 0 && (
                                <p className="text-muted-foreground p-6 text-center text-sm">No hay cobradores asignados a rutas.</p>
                            )}
                        </div>
                    </Panel>

                    <Panel className="overflow-hidden p-3">
                        <PointsMap apiKey={googleMapsKey} markers={markers} paths={paths} className="h-[520px] w-full" />
                    </Panel>
                </div>

                <Panel className="overflow-hidden">
                    <PanelHeader title="Gestiones del día" description={`${visibleEvents.length} registro(s)`} />
                    <div className="divide-y">
                        {visibleEvents.map((event, i) => (
                            <div key={i} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                                <ToneBadge tone={event.kind === 'payment' ? 'green' : 'blue'}>
                                    {event.kind === 'payment' ? 'Cobro' : 'Visita'}
                                </ToneBadge>
                                <div className="min-w-36 flex-1">
                                    {can('prestamos.ver') ? (
                                        <Link href={route('admin.loans.show', event.loan_code)} className="font-medium hover:underline">
                                            {event.title}
                                        </Link>
                                    ) : (
                                        event.title
                                    )}
                                    <span className="text-muted-foreground"> · {event.detail}</span>
                                </div>
                                <span className={cn('num shrink-0 text-xs', event.far ? 'font-semibold text-rose-600' : 'text-muted-foreground')}>
                                    {event.lat === null ? 'sin GPS' : `a ${distance(event.distance)}`}
                                </span>
                                <span className="text-muted-foreground shrink-0 text-xs">{formatDateTime(event.at)}</span>
                                {can('prestamos.ver') && <ViewLink label="Ver préstamo" href={route('admin.loans.show', event.loan_code)} />}
                            </div>
                        ))}
                        {visibleEvents.length === 0 && (
                            <p className="text-muted-foreground p-8 text-center text-sm">Sin cobros ni visitas registrados.</p>
                        )}
                    </div>
                </Panel>
            </div>
        </AdminLayout>
    );
}
