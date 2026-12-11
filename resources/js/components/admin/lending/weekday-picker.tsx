/**
 * DÍAS DE COBRO: botones Lun…Dom que se marcan con un clic (ISO: 1 = lunes … 7 = domingo).
 *   <WeekdayPicker value={data.collection_weekdays} onChange={(days) => setData('collection_weekdays', days)} />
 * Siempre queda al menos un día marcado.
 */
import { cn } from '@/lib/utils';

export const WEEKDAYS = [
    { id: 1, short: 'Lun', name: 'Lunes' },
    { id: 2, short: 'Mar', name: 'Martes' },
    { id: 3, short: 'Mié', name: 'Miércoles' },
    { id: 4, short: 'Jue', name: 'Jueves' },
    { id: 5, short: 'Vie', name: 'Viernes' },
    { id: 6, short: 'Sáb', name: 'Sábado' },
    { id: 7, short: 'Dom', name: 'Domingo' },
];

/** Texto corto como en el servidor (Weekdays::label): "Todos los días", "Lun a Sáb", "Lun, Mié, Vie". */
export function weekdaysLabel(days: number[]): string {
    const sorted = [...days].sort((a, b) => a - b);
    if (sorted.length === 7) return 'Todos los días';
    const consecutive = sorted.length > 2 && sorted[sorted.length - 1] - sorted[0] === sorted.length - 1;
    const short = (id: number) => WEEKDAYS.find((d) => d.id === id)?.short ?? '';
    return consecutive ? `${short(sorted[0])} a ${short(sorted[sorted.length - 1])}` : sorted.map(short).join(', ');
}

export function WeekdayPicker({ value, onChange, className }: { value: number[]; onChange: (days: number[]) => void; className?: string }) {
    const toggle = (day: number) => {
        const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b);
        if (next.length > 0) onChange(next);
    };

    return (
        <div role="group" aria-label="Días de cobro" className={cn('flex flex-wrap gap-1', className)}>
            {WEEKDAYS.map((day) => {
                const checked = value.includes(day.id);
                return (
                    <button
                        key={day.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={day.name}
                        title={day.name}
                        onClick={() => toggle(day.id)}
                        className={cn(
                            'h-7 min-w-11 rounded-full border px-2.5 text-xs font-medium transition-colors',
                            checked
                                ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
                                : 'bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground dark:bg-background/60',
                        )}
                    >
                        {day.short}
                    </button>
                );
            })}
        </div>
    );
}
