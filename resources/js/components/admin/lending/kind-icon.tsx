/** Ícono del tipo de prenda: joyas de oro o plata, electrónicos, vehículos u otros. Uso: <KindIcon kind="jewelry" /> */
import { cn } from '@/lib/utils';
import { Car, Gem, Package, Smartphone, type LucideIcon } from 'lucide-react';

const kinds: Record<string, { icon: LucideIcon; className: string; label: string }> = {
    jewelry: { icon: Gem, className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', label: 'Joyas de oro' },
    silver: { icon: Gem, className: 'bg-slate-500/10 text-slate-600 dark:text-slate-300', label: 'Joyas de plata' },
    electronics: { icon: Smartphone, className: 'bg-sky-500/10 text-sky-600 dark:text-sky-400', label: 'Electrónicos' },
    vehicle: { icon: Car, className: 'bg-violet-500/10 text-violet-600 dark:text-violet-400', label: 'Vehículos' },
    other: { icon: Package, className: 'bg-muted text-foreground/70', label: 'Otros' },
};

export function KindIcon({ kind, className }: { kind: string; className?: string }) {
    const style = kinds[kind] ?? kinds.other;
    const Icon = style.icon;

    return (
        <span title={style.label} className={cn('inline-flex size-7 shrink-0 items-center justify-center rounded-md', style.className, className)}>
            <Icon className="size-4" />
        </span>
    );
}
