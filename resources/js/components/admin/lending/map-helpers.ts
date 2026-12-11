/*
 * Puntos del mapa a partir de los datos del préstamo: lugares del cliente, cobros y visitas.
 */
import { type MapMarker } from '@/components/admin/common/points-map';
import { formatDateTime } from '@/lib/format';
import { distance, money } from '@/lib/money';
import { type LoanPaymentRow, type MapPoint } from '@/types/admin/lending';

/** Color y letra de cada tipo de lugar del cliente. */
export const PLACE_STYLES: Record<string, { color: string; label: string }> = {
    home: { color: '#2563eb', label: 'D' },
    business: { color: '#d97706', label: 'N' },
    work: { color: '#7c3aed', label: 'T' },
    other: { color: '#475569', label: 'O' },
};

export function placeMarkers(points: MapPoint[], prefix = ''): MapMarker[] {
    return points.map((point) => ({
        lat: point.lat,
        lng: point.lng,
        title: `${prefix}${point.label}`,
        color: PLACE_STYLES[point.type]?.color,
        label: PLACE_STYLES[point.type]?.label,
        info: [point.address, point.reference && `Ref: ${point.reference}`, point.visit_hours && `Horario: ${point.visit_hours}`]
            .filter(Boolean)
            .join('\n'),
    }));
}

/** Cobros con GPS: verde si fue cerca del cliente, rojo si fue más lejos que la geocerca. */
export function paymentMarkers(payments: LoanPaymentRow[], geofence: number): MapMarker[] {
    return payments
        .filter((p) => p.latitude && p.longitude && !p.voided_at)
        .map((p) => ({
            lat: Number(p.latitude),
            lng: Number(p.longitude),
            title: `Cobro ${p.number} · ${money(p.amount)}`,
            color: p.distance_meters !== null && p.distance_meters > geofence ? '#e11d48' : '#16a34a',
            label: '$',
            info: `${formatDateTime(p.paid_at)} · ${p.collector ?? ''}\nA ${distance(p.distance_meters)} del cliente`,
        }));
}
