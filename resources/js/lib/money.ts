/*
 * DINERO EN PANTALLA. Laravel manda los montos como texto con 2 decimales ("1234.50"): aquí se muestran en Bs.
 * Uso: money(loan.balance) → "Bs 1.234,50"   ·   toNumber('12.5') → 12.5
 */

const formatter = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Convierte un monto (texto o número) a número; vacío o inválido = 0. */
export function toNumber(value: string | number | null | undefined): number {
    const number = typeof value === 'number' ? value : parseFloat(value ?? '');
    return Number.isFinite(number) ? number : 0;
}

/** "Bs 1.234,50". Con withSymbol=false solo el número: "1.234,50". */
export function money(value: string | number | null | undefined, withSymbol = true): string {
    const text = formatter.format(toNumber(value));
    return withSymbol ? `Bs ${text}` : text;
}

/** Suma montos sin errores de coma flotante (trabaja en centavos). */
export function sumMoney(values: (string | number | null | undefined)[]): number {
    return values.reduce<number>((total, value) => total + Math.round(toNumber(value) * 100), 0) / 100;
}

/** Distancia legible: 85 m · 1,2 km. */
export function distance(meters: number | null | undefined): string {
    if (meters === null || meters === undefined) return '—';
    return meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} km`;
}

/** Para tarjetas de indicadores: sin centavos desde Bs 1.000 → "Bs 15.694" (el detalle completo va en tablas). */
export function moneyShort(value: string | number | null | undefined): string {
    const number = toNumber(value);
    return Math.abs(number) >= 1000 ? `Bs ${Math.round(number).toLocaleString('es-BO')}` : money(number);
}
