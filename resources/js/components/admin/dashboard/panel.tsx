/**
 * TARJETA BASE de cada bloque (dashboard y módulos): fondo sólido, borde fino y sombra suave.
 */
import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
    // min-w-0: dentro de una grilla, el panel no se estira más que su columna (si no, en celular empuja la página de costado)
    return <div className={cn('surface min-w-0 rounded-xl', className)}>{children}</div>;
}

/** Encabezado de un panel: ícono opcional, título, subtítulo y algo a la derecha (enlace, total, botones…). */
export function PanelHeader({
    title,
    description,
    aside,
    icon: Icon,
    className,
}: {
    title: string;
    description?: string;
    aside?: React.ReactNode;
    icon?: LucideIcon;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5', className)}>
            <div className="flex min-w-0 items-center gap-3">
                {Icon && (
                    <div className="bg-muted text-foreground/70 flex size-7 shrink-0 items-center justify-center rounded-md">
                        <Icon className="size-3.5" />
                    </div>
                )}
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold">{title}</h2>
                    {description && <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>}
                </div>
            </div>
            {aside}
        </div>
    );
}
