/**
 * Pieza del Dashboard: cobranza por día (barras en HTML + CSS, sin librerías).
 * Hoy va en verde fuerte; al pasar el mouse se ve el monto del día.
 */
import { money } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export interface DailyTotal {
    label: string;
    date: string;
    total: number;
}

export function CollectionChart({ data }: { data: DailyTotal[] }) {
    const [hover, setHover] = useState<number | null>(null);
    const max = Math.max(1, ...data.map((d) => d.total));
    const average = data.length ? data.reduce((sum, d) => sum + d.total, 0) / data.length : 0;
    const last = data.length - 1;

    return (
        <div className="relative h-40" onMouseLeave={() => setHover(null)}>
            {average > 0 && (
                <div
                    className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-amber-500/80"
                    style={{ bottom: `${(average / max) * 100}%` }}
                >
                    <span className="bg-card text-muted-foreground num absolute right-0 -translate-y-1/2 rounded px-1.5 text-[11px]">
                        Prom. {money(average)}
                    </span>
                </div>
            )}
            <div className="absolute inset-0 flex items-end gap-1 sm:gap-2">
                {data.map((d, i) => (
                    <div key={d.date} className="relative flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)}>
                        {hover === i && (
                            <div className="bg-foreground text-background num absolute -top-1 left-1/2 z-20 -translate-x-1/2 -translate-y-full rounded-md px-2 py-1 text-xs whitespace-nowrap shadow">
                                {d.label}: {money(d.total)}
                            </div>
                        )}
                        <div
                            className={cn(
                                'w-full rounded-t-md transition-[height,background-color]',
                                i === last ? 'bg-emerald-500' : hover === i ? 'bg-emerald-400' : 'bg-emerald-500/30',
                            )}
                            style={{ height: `${Math.max(2, (d.total / max) * 100)}%` }}
                        />
                        <span
                            className={cn(
                                'text-muted-foreground mt-1.5 truncate text-center text-[10px]',
                                i === last && 'text-foreground font-semibold',
                            )}
                        >
                            {d.label}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}
