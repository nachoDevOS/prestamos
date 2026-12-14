import { PointsMap, directionsUrl, type MapMarker } from '@/components/admin/common/points-map';
import { Segmented } from '@/components/admin/common/segmented';
import { ToneBadge, type BadgeTone } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { PLACE_STYLES } from '@/components/admin/lending/map-helpers';
import { Input } from '@/components/ui/input';
import FieldLayout from '@/layouts/field/field-layout';
import { distance, money, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type MapPoint } from '@/types/admin/lending';
import { Head, Link, router } from '@inertiajs/react';
import { Eye, Navigation, Phone, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

/*
 * PÁGINA: App del cobrador — Mi ruta de hoy  (ruta /cobrador, permiso cobranza.ver)
 * Props: Field\CollectorController@index. Los clientes se ordenan por cercanía a la posición actual del celular.
 */

interface FieldLoan {
    code: string;
    number: string;
    customer: { full_name: string; full_phone: string | null; photo_thumb: string | null; address: string | null };
    route: { name: string; color: string } | null;
    installment_amount: string;
    due_today: string;
    overdue_count: number;
    days_late: number;
    balance: string;
    points: MapPoint[];
    visited_today: string | null;
    visited_tone: BadgeTone | null;
}

interface Props {
    loans: FieldLoan[];
    stats: { clients: number; to_collect: string; collected: string; payments: number; visited: number; in_hand: string };
    routes: { name: string; color: string }[];
    trackingSeconds: number;
    googleMapsKey: string | null;
}

type View = 'pending' | 'all' | 'map';

/** Distancia en metros entre dos puntos (haversine). */
function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return Math.round(6371000 * 2 * Math.asin(Math.sqrt(h)));
}

export default function FieldIndex({ loans, stats, routes, trackingSeconds, googleMapsKey }: Props) {
    const imageUrl = useStorageUrl();
    const [view, setView] = useState<View>('pending');
    const [search, setSearch] = useState('');
    const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);

    // Posición actual para ordenar por cercanía
    useEffect(() => {
        if (!('geolocation' in navigator)) return;
        const watch = navigator.geolocation.watchPosition(
            (p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => undefined,
            {
                enableHighAccuracy: true,
                maximumAge: 30000,
            },
        );
        return () => navigator.geolocation.clearWatch(watch);
    }, []);

    // Recarga los datos cada 2 minutos (otros cobros, cambios de ruta)
    useEffect(() => {
        const timer = setInterval(() => router.reload({ only: ['loans', 'stats'] }), 120_000);
        return () => clearInterval(timer);
    }, []);

    const rows = useMemo(() => {
        const text = search.trim().toLowerCase();
        return loans
            .map((loan) => {
                const nearest = here && loan.points.length > 0 ? Math.min(...loan.points.map((p) => meters(here, p))) : null;
                return { ...loan, nearest };
            })
            .filter((loan) => (view === 'pending' ? !loan.visited_today && toNumber(loan.due_today) > 0 : true))
            .filter((loan) => !text || loan.customer.full_name.toLowerCase().includes(text) || loan.number.toLowerCase().includes(text))
            .sort((a, b) => (a.nearest ?? Infinity) - (b.nearest ?? Infinity) || b.days_late - a.days_late);
    }, [loans, here, view, search]);

    const markers = useMemo<MapMarker[]>(
        () =>
            loans.flatMap((loan) =>
                loan.points.map((point) => ({
                    lat: point.lat,
                    lng: point.lng,
                    title: `${loan.customer.full_name} · ${point.label}`,
                    color: loan.visited_today ? '#94a3b8' : loan.days_late > 0 ? '#e11d48' : PLACE_STYLES[point.type]?.color,
                    label: PLACE_STYLES[point.type]?.label,
                    info: `Cobrar hoy: ${money(loan.due_today)}${loan.days_late > 0 ? ` · ${loan.days_late} d de mora` : ''}\n${point.address ?? ''}`,
                    onClick: () => router.visit(route('field.loans.show', loan.code)),
                })),
            ),
        [loans],
    );

    const progress = stats.clients > 0 ? Math.round((stats.visited * 100) / stats.clients) : 0;

    return (
        <FieldLayout title="Mi ruta de hoy" subtitle={routes.map((r) => r.name).join(' · ') || undefined} trackingSeconds={trackingSeconds}>
            <Head title="Mi ruta" />

            <div className="grid grid-cols-3 gap-2">
                <Figure label="Por cobrar hoy" value={money(stats.to_collect)} />
                <Figure label={`Cobrado (${stats.payments})`} value={money(stats.collected)} tone="green" />
                <Figure label="En mano" value={money(stats.in_hand)} tone="amber" />
            </div>
            <div className="bg-card rounded-xl border p-3">
                <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Visitados</span>
                    <span className="num font-medium">
                        {stats.visited} de {stats.clients}
                    </span>
                </div>
                <div className="bg-muted mt-1.5 h-2 overflow-hidden rounded-full">
                    <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${progress}%` }} />
                </div>
            </div>

            <div className="bg-card overflow-hidden rounded-xl border">
                <Segmented
                    value={view}
                    onChange={setView}
                    options={[
                        { id: 'pending', name: 'Pendientes', count: loans.filter((l) => !l.visited_today && toNumber(l.due_today) > 0).length },
                        { id: 'all', name: 'Todos', count: loans.length },
                        { id: 'map', name: 'Mapa' },
                    ]}
                />
                {view !== 'map' && (
                    <div className="relative border-b p-2">
                        <Search className="text-muted-foreground absolute top-1/2 left-5 size-4 -translate-y-1/2" />
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente…" className="pl-9" />
                    </div>
                )}

                {view === 'map' ? (
                    <PointsMap apiKey={googleMapsKey} markers={markers} className="h-[65vh] w-full rounded-none" />
                ) : (
                    <div className="divide-y">
                        {rows.map((loan) => {
                            const point = loan.points[0];
                            const phone = loan.customer.full_phone?.replace(/\D/g, '');

                            return (
                                <div key={loan.code} className={cn('flex gap-3 p-3', loan.visited_today && 'opacity-60')}>
                                    <Link href={route('field.loans.show', loan.code)} className="flex min-w-0 flex-1 gap-3">
                                        <CustomerAvatar
                                            name={loan.customer.full_name}
                                            src={imageUrl(loan.customer.photo_thumb)}
                                            className="size-11"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold">{loan.customer.full_name}</p>
                                            <p className="text-muted-foreground truncate text-xs">
                                                {point?.address ?? loan.customer.address ?? 'Sin dirección'}
                                            </p>
                                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                {loan.days_late > 0 && <ToneBadge tone="red">{loan.days_late} d mora</ToneBadge>}
                                                {loan.visited_today && (
                                                    <ToneBadge tone={loan.visited_tone ?? 'slate'}>{loan.visited_today}</ToneBadge>
                                                )}
                                                {loan.nearest !== null && (
                                                    <span className="text-muted-foreground text-[11px]">a {distance(loan.nearest)}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="num font-bold">{money(loan.due_today)}</p>
                                            <p className="text-muted-foreground num text-[11px]">saldo {money(loan.balance)}</p>
                                        </div>
                                    </Link>
                                    <div className="flex shrink-0 flex-col gap-1.5">
                                        <Link
                                            href={route('field.loans.show', loan.code)}
                                            className="btn-icon btn-icon-primary"
                                            aria-label="Ver préstamo"
                                        >
                                            <Eye />
                                        </Link>
                                        {point && (
                                            <a
                                                href={directionsUrl(point.lat, point.lng)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="btn-icon btn-icon-primary"
                                                aria-label="Cómo llegar"
                                            >
                                                <Navigation className="size-4" />
                                            </a>
                                        )}
                                        {phone && (
                                            <a href={`tel:+${phone}`} className="btn-icon btn-icon-success" aria-label="Llamar">
                                                <Phone className="size-4" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {rows.length === 0 && (
                            <p className="text-muted-foreground p-8 text-center text-sm">
                                {view === 'pending' ? '¡Listo! No quedan clientes pendientes por hoy.' : 'Sin clientes en tu ruta.'}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </FieldLayout>
    );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'amber' }) {
    return (
        <div className="bg-card rounded-xl border p-2.5">
            <p className="text-muted-foreground truncate text-[11px]">{label}</p>
            <p
                className={cn(
                    'num truncate text-[15px] font-bold',
                    tone === 'green' && 'text-emerald-700 dark:text-emerald-400',
                    tone === 'amber' && 'text-amber-700 dark:text-amber-400',
                )}
            >
                {value}
            </p>
        </div>
    );
}
