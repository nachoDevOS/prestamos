import { Button } from '@/components/ui/button';
import { CheckCircle2, Printer, X } from 'lucide-react';

export function SaleDoneBanner({ message, receipt, onClose }: { message: string; receipt?: string | null; onClose: () => void }) {
    return (
        <aside
            role="status"
            className="bg-card animate-in slide-in-from-right pointer-events-auto fixed right-0 bottom-6 z-50 w-[28rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-l-xl border border-r-0 shadow-xl"
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 pr-3 pl-4">
                <CheckCircle2 className="size-8 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-28 flex-1">
                    <p className="text-sm leading-tight font-semibold">Venta realizada</p>
                    <p className="text-muted-foreground mt-1 text-xs">{message}</p>
                </div>
                <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Cerrar" onClick={onClose}>
                    <X className="size-4" />
                </button>
                {receipt && (
                    <div className="flex w-full justify-end">
                        <Button asChild size="sm" variant="outline">
                            <a href={receipt} target="_blank" rel="noreferrer">
                                <Printer /> Imprimir recibo
                            </a>
                        </Button>
                    </div>
                )}
            </div>
        </aside>
    );
}
