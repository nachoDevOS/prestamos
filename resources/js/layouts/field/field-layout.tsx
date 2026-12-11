/**
 * MARCO DE LA APP DEL COBRADOR (celular): barra superior simple, contenido a lo ancho y avisos.
 * Mientras está abierta envía la ubicación del cobrador cada `trackingSeconds` (CollectorController@location),
 * así el supervisor lo ve en Monitoreo.
 *
 *   <FieldLayout title="Mi ruta" back={route('field.index')} trackingSeconds={60}> … </FieldLayout>
 */
import { FlashToast } from '@/components/shared/flash-toast';
import { useCan } from '@/hooks/use-can';
import { type SharedData } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft, LayoutGrid, LogOut, MapPinOff, Radio } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface FieldLayoutProps {
    title: string;
    subtitle?: string;
    back?: string;
    trackingSeconds?: number;
    children: React.ReactNode;
}

/** Lee el token CSRF que Laravel deja en la cookie XSRF-TOKEN (para peticiones fetch fuera de Inertia). */
function csrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

interface BatteryManager {
    level: number;
}

/** Envía la posición del celular cada cierto tiempo. Devuelve si el GPS está funcionando. */
function useLocationTracking(seconds: number | undefined): 'off' | 'on' | 'denied' {
    const [status, setStatus] = useState<'off' | 'on' | 'denied'>('off');
    const lastSent = useRef(0);

    useEffect(() => {
        if (!seconds || !('geolocation' in navigator)) return;

        const send = async (position: GeolocationPosition) => {
            setStatus('on');
            const now = Date.now();
            if (now - lastSent.current < seconds * 1000) return;
            lastSent.current = now;

            let battery: number | undefined;
            try {
                const manager = await (navigator as Navigator & { getBattery?: () => Promise<BatteryManager> }).getBattery?.();
                battery = manager ? Math.round(manager.level * 100) : undefined;
            } catch {
                battery = undefined;
            }

            fetch(route('field.location'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': csrfToken() },
                credentials: 'same-origin',
                body: JSON.stringify({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    accuracy: Math.round(position.coords.accuracy),
                    battery,
                }),
            }).catch(() => undefined);
        };

        const watch = navigator.geolocation.watchPosition(send, () => setStatus('denied'), { enableHighAccuracy: true, maximumAge: 15000 });
        return () => navigator.geolocation.clearWatch(watch);
    }, [seconds]);

    return status;
}

export default function FieldLayout({ title, subtitle, back, trackingSeconds, children }: FieldLayoutProps) {
    const { auth } = usePage<SharedData>().props;
    const can = useCan();
    const gps = useLocationTracking(trackingSeconds);

    return (
        <div className="bg-muted/40 min-h-screen pb-10">
            <header className="bg-primary text-primary-foreground sticky top-0 z-30 shadow">
                <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-3">
                    {back ? (
                        <Link href={back} className="-ml-1 rounded-md p-2 hover:bg-white/10" aria-label="Volver">
                            <ArrowLeft className="size-5" />
                        </Link>
                    ) : (
                        <span className="w-1" />
                    )}
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] leading-tight font-semibold">{title}</p>
                        <p className="truncate text-[11px] opacity-80">{subtitle ?? auth.user.name}</p>
                    </div>
                    {trackingSeconds && (
                        <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px]" title="Ubicación">
                            {gps === 'denied' ? (
                                <MapPinOff className="size-3.5" />
                            ) : (
                                <Radio className={gps === 'on' ? 'size-3.5 animate-pulse' : 'size-3.5'} />
                            )}
                            {gps === 'denied' ? 'Sin GPS' : gps === 'on' ? 'GPS' : '…'}
                        </span>
                    )}
                    {can('prestamos.ver') && (
                        <Link href={route('dashboard')} className="rounded-md p-2 hover:bg-white/10" aria-label="Ir al panel">
                            <LayoutGrid className="size-5" />
                        </Link>
                    )}
                    <Link href={route('logout')} method="post" as="button" className="rounded-md p-2 hover:bg-white/10" aria-label="Cerrar sesión">
                        <LogOut className="size-5" />
                    </Link>
                </div>
            </header>
            {gps === 'denied' && (
                <p className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900">
                    Activa la ubicación del celular: los cobros sin GPS quedan marcados para revisión.
                </p>
            )}
            <main className="mx-auto flex max-w-3xl flex-col gap-4 p-3 sm:p-4">{children}</main>
            <FlashToast />
        </div>
    );
}
