/**
 * BARRA DE AVANCE (porcentaje pagado de un préstamo, cuotas, metas).
 * Uso: <ProgressBar value={65} />   ·   tone: blue | green | amber | red
 */
import { cn } from '@/lib/utils';

const tones = { blue: 'bg-primary', green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-rose-500' };

export function ProgressBar({
    value,
    tone,
    showLabel = true,
    className,
}: {
    value: number;
    tone?: keyof typeof tones;
    showLabel?: boolean;
    className?: string;
}) {
    const percent = Math.max(0, Math.min(100, value));
    const color = tone ?? (percent >= 100 ? 'green' : 'blue');

    return (
        <div className={cn('flex items-center gap-2', className)}>
            <div className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                <div className={cn('h-full rounded-full transition-[width]', tones[color])} style={{ width: `${percent}%` }} />
            </div>
            {showLabel && <span className="num text-muted-foreground w-9 text-right text-xs">{percent}%</span>}
        </div>
    );
}
