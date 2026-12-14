/**
 * BOTONES DE ACCIÓN de una fila de tabla (Editar, Activar, Eliminar…), siempre visibles.
 * Uso:
 *   <RowActions>
 *       <ActionButton icon={Pencil} tone="warning" label="Editar" onClick={...} />
 *       <ActionButton icon={Trash2} label="Eliminar" tone="danger" onClick={...} />
 *   </RowActions>
 * Se ve solo el ícono; el nombre (o el motivo si está deshabilitado) aparece al pasar el mouse.
 */
import { Detail } from '@/components/admin/common/data-table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import { Eye, type LucideIcon } from 'lucide-react';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'print' | 'download';

// Cada tipo usa una clase global de app.css (sección "BOTONES DE ÍCONO"), que trae el color y el efecto
const toneClasses: Record<Tone, string> = {
    default: 'btn-icon-primary', // Ver (azul)
    success: 'btn-icon-success', // Activar (verde)
    warning: 'btn-icon-warning', // Editar o desactivar (naranja)
    danger: 'btn-icon-danger', // Eliminar (rojo)
    print: 'btn-icon-print', // Imprimir (verde petróleo)
    download: 'btn-icon-download', // Descargar (violeta)
};

interface ActionButtonProps {
    icon: LucideIcon;
    label: string;
    onClick: () => void;
    tone?: Tone;
    disabled?: boolean;
    /** Motivo que se muestra al pasar el mouse cuando el botón está deshabilitado */
    disabledReason?: string;
}

export function ActionButton({ icon: Icon, label, onClick, tone = 'default', disabled, disabledReason }: ActionButtonProps) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                {/* El <span> deja mostrar la etiqueta aunque el botón esté deshabilitado */}
                <span tabIndex={disabled ? 0 : -1} className="inline-flex">
                    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className={cn('btn-icon', toneClasses[tone])}>
                        <Icon />
                    </button>
                </span>
            </TooltipTrigger>
            <TooltipContent>{disabled && disabledReason ? disabledReason : label}</TooltipContent>
        </Tooltip>
    );
}

export function RowActions({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={cn('flex items-center justify-end gap-1.5', className)}>{children}</div>;
}

export function ViewLink({ href, label }: { href: string; label: string }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Link href={href} aria-label={label} className="btn-icon btn-icon-primary">
                    <Eye />
                </Link>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

export function DetailAction({
    label,
    title,
    fields,
    children,
}: {
    label: string;
    title: string;
    fields: Record<string, React.ReactNode>;
    children?: React.ReactNode;
}) {
    return (
        <Dialog>
            <Tooltip>
                <TooltipTrigger asChild>
                    <DialogTrigger className="btn-icon btn-icon-primary" aria-label={label}>
                        <Eye />
                    </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent>{label}</TooltipContent>
            </Tooltip>
            <DialogContent aria-describedby={undefined} className="wrap-anywhere max-h-[85dvh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                {children}
                <div className="grid grid-cols-2 gap-4">
                    {Object.entries(fields).map(([key, value]) => (
                        <Detail key={key} label={key}>
                            {value ?? '—'}
                        </Detail>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
