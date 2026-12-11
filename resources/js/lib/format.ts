/*
 * Funciones pequeñas para mostrar fechas y textos en español.
 * Úsalas en cualquier archivo con: import { formatDate } from '@/lib/format';
 */

/** "Buenos días" / "Buenas tardes" / "Buenas noches" según la hora actual. */
export function greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
}

/** Formatea una fecha que llega de Laravel, ej: formatDate(user.created_at) → "19 oct 2026". */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }): string {
    // toLocaleString (y no toLocaleDateString) para poder incluir también la hora si se pide
    return new Date(date).toLocaleString('es', options);
}

/** "hace 4 días", "Justo ahora", "Nunca"... */
export function relativeTime(date: string | null): string {
    if (!date) return 'Nunca';
    const diff = (new Date(date).getTime() - Date.now()) / 1000;
    const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
        ['year', 31536000],
        ['month', 2592000],
        ['day', 86400],
        ['hour', 3600],
        ['minute', 60],
    ];
    for (const [unit, seconds] of units) {
        if (Math.abs(diff) >= seconds) return rtf.format(Math.round(diff / seconds), unit);
    }
    return 'Justo ahora';
}

/** Solo la fecha de un campo "Y-m-d" sin correrla por zona horaria: formatDay('2026-12-01') → "01 dic 2026". */
export function formatDay(
    date: string | null | undefined,
    options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' },
): string {
    if (!date) return '—';
    const [y, m, d] = date.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es', options);
}

/** Código público para leerlo mejor, en grupos de 4: DRJA-G95Q-DSJX-EQP7. En la URL y en la base va sin guiones. */
export function formatPublicCode(code: string): string {
    return code.match(/.{1,4}/g)?.join('-') ?? code;
}

/** Fecha de hoy del navegador en formato "Y-m-d" (sin correrla a UTC). Sirve para comparar con fechas de Laravel. */
export function localToday(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Fecha y hora corta: "08 dic, 14:30". */
export function formatDateTime(date: string | null | undefined): string {
    if (!date) return '—';
    return new Date(date).toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
