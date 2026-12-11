/**
 * MAPA CON VARIOS PUNTOS: clientes, cobros, cobradores y sus recorridos.
 *
 *   <PointsMap apiKey={key} markers={[{ lat, lng, title: 'Domicilio', color: '#2563eb', label: 'D', info: 'Calle…' }]} />
 *   <PointsMap apiKey={key} markers={…} paths={[{ color: '#16a34a', points: [{ lat, lng }, …] }]} circles={[{ lat, lng, radius: 300 }]} />
 *
 * Se ajusta solo para que se vean todos los puntos. Al tocar un punto muestra su `info` (texto o HTML simple escapado).
 * Sin key (GOOGLE_MAPS_API_KEY vacío) muestra la lista de puntos con un enlace a Google Maps.
 */
import { GOOGLE_MAPS_AUTH_FAILURE, loadGoogleMaps } from '@/lib/google-maps';
import { cn } from '@/lib/utils';
import { MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const DEFAULT_CENTER = { lat: -14.8333, lng: -64.9 };

export interface MapMarker {
    lat: number;
    lng: number;
    title: string;
    /** Color del punto (hex). Por defecto azul */
    color?: string;
    /** Letra o número dentro del punto */
    label?: string;
    /** Texto que aparece al tocar el punto (puede tener saltos de línea) */
    info?: string;
    /** Punto chico (ej: posiciones del recorrido) */
    small?: boolean;
    onClick?: () => void;
}

export interface MapPath {
    color: string;
    points: { lat: number; lng: number }[];
}

export interface MapCircle {
    lat: number;
    lng: number;
    radius: number;
    color?: string;
}

interface PointsMapProps {
    apiKey: string | null;
    markers: MapMarker[];
    paths?: MapPath[];
    circles?: MapCircle[];
    className?: string;
}

/** Enlace para abrir la ubicación en Google Maps (navegación en el celular). */
export function directionsUrl(lat: number | string, lng: number | string): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

export function PointsMap({ apiKey, markers, paths = [], circles = [], className }: PointsMapProps) {
    const element = useRef<HTMLDivElement>(null);
    const map = useRef<google.maps.Map | null>(null);
    const overlays = useRef<{ setMap: (map: google.maps.Map | null) => void }[]>([]);
    const infoWindow = useRef<google.maps.InfoWindow | null>(null);
    const [ready, setReady] = useState(false);
    const [failure, setFailure] = useState<string>();

    useEffect(() => {
        if (!apiKey) return;
        let cancelled = false;
        const onAuthFailure = () => setFailure('Google rechazó la API key. Revisa GOOGLE_MAPS_API_KEY y sus restricciones.');
        window.addEventListener(GOOGLE_MAPS_AUTH_FAILURE, onAuthFailure);

        loadGoogleMaps(apiKey)
            .then(async () => {
                const { Map, InfoWindow } = (await google.maps.importLibrary('maps')) as google.maps.MapsLibrary;
                await google.maps.importLibrary('marker');
                if (cancelled || !element.current) return;
                map.current = new Map(element.current, { center: DEFAULT_CENTER, zoom: 13, streetViewControl: false, fullscreenControl: true });
                infoWindow.current = new InfoWindow();
                setReady(true);
            })
            .catch(() => setFailure('No se pudo cargar Google Maps. Revisa tu conexión.'));

        return () => {
            cancelled = true;
            window.removeEventListener(GOOGLE_MAPS_AUTH_FAILURE, onAuthFailure);
            overlays.current.forEach((o) => o.setMap(null));
            overlays.current = [];
            map.current = null;
        };
    }, [apiKey]);

    // Redibuja puntos, recorridos y círculos cuando cambian (sin recrear el mapa)
    useEffect(() => {
        const current = map.current;
        if (!ready || !current) return;

        overlays.current.forEach((o) => o.setMap(null));
        overlays.current = [];
        const bounds = new google.maps.LatLngBounds();

        paths.forEach((path) => {
            if (path.points.length < 2) return;
            overlays.current.push(
                new google.maps.Polyline({ map: current, path: path.points, strokeColor: path.color, strokeOpacity: 0.85, strokeWeight: 3 }),
            );
            path.points.forEach((p) => bounds.extend(p));
        });

        circles.forEach((circle) => {
            overlays.current.push(
                new google.maps.Circle({
                    map: current,
                    center: { lat: circle.lat, lng: circle.lng },
                    radius: circle.radius,
                    strokeColor: circle.color ?? '#2563eb',
                    strokeOpacity: 0.4,
                    strokeWeight: 1,
                    fillColor: circle.color ?? '#2563eb',
                    fillOpacity: 0.06,
                }),
            );
        });

        markers.forEach((m) => {
            const marker = new google.maps.Marker({
                map: current,
                position: { lat: m.lat, lng: m.lng },
                title: m.title,
                label: m.label && !m.small ? { text: m.label, color: '#fff', fontSize: '11px', fontWeight: '700' } : undefined,
                icon: {
                    path: google.maps.SymbolPath.CIRCLE,
                    scale: m.small ? 4 : 11,
                    fillColor: m.color ?? '#2563eb',
                    fillOpacity: 1,
                    strokeColor: '#ffffff',
                    strokeWeight: 2,
                },
                zIndex: m.small ? 1 : 10,
            });
            marker.addListener('click', () => {
                if (m.onClick) {
                    m.onClick();
                    return;
                }
                const body = `<div style="font:13px system-ui;max-width:240px;color:#111"><strong>${escapeHtml(m.title)}</strong>${
                    m.info ? `<div style="margin-top:4px;white-space:pre-line">${escapeHtml(m.info)}</div>` : ''
                }<div style="margin-top:6px"><a href="${directionsUrl(m.lat, m.lng)}" target="_blank" rel="noreferrer">Cómo llegar ↗</a></div></div>`;
                infoWindow.current?.setContent(body);
                infoWindow.current?.open({ map: current, anchor: marker });
            });
            overlays.current.push(marker);
            bounds.extend({ lat: m.lat, lng: m.lng });
        });

        if (!bounds.isEmpty()) {
            current.fitBounds(bounds, 48);
            // Con un solo punto fitBounds acerca demasiado
            google.maps.event.addListenerOnce(current, 'idle', () => {
                if ((current.getZoom() ?? 0) > 17) current.setZoom(17);
            });
        }
    }, [ready, markers, paths, circles]);

    if (!apiKey || failure) {
        return (
            <div className={cn('bg-muted/50 flex flex-col gap-2 overflow-auto rounded-lg p-4 text-sm', className)}>
                <p className="text-muted-foreground text-xs">{failure ?? 'Mapa no disponible: falta GOOGLE_MAPS_API_KEY en el .env.'}</p>
                {markers
                    .filter((m) => !m.small)
                    .map((m, i) => (
                        <a
                            key={i}
                            href={directionsUrl(m.lat, m.lng)}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:bg-muted flex items-center gap-2 rounded-md p-1.5"
                        >
                            <MapPin className="size-4 shrink-0" style={{ color: m.color ?? '#2563eb' }} />
                            <span className="truncate font-medium">{m.title}</span>
                            <span className="text-muted-foreground num ml-auto shrink-0 text-xs">
                                {m.lat.toFixed(5)}, {m.lng.toFixed(5)}
                            </span>
                        </a>
                    ))}
            </div>
        );
    }

    return <div ref={element} className={cn('bg-muted rounded-lg', className)} />;
}
