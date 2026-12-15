/**
 * AVISOS FLOTANTES (abajo a la derecha).
 * Muestra los mensajes que Laravel manda con ->with('success', '...') o ->with('error', '...').
 */
import { SaleDoneBanner } from '@/components/admin/sales/sale-done-banner';
import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { CheckCircle2, Printer, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Toast {
    id: number;
    type: 'success' | 'error';
    message: string;
    /** Enlace al recibo para imprimir (cobros) */
    receipt?: string | null;
}

export function FlashToast() {
    const {
        component,
        props: { flash },
    } = usePage<SharedData>();
    const isPos = component === 'admin/sales/pos';
    const [toasts, setToasts] = useState<Toast[]>([]);

    // Cada vez que llega un mensaje nuevo lo agregamos, y lo quitamos a los 4 segundos
    useEffect(() => {
        const incoming: Toast[] = [];
        if (flash?.success) incoming.push({ id: Date.now(), type: 'success', message: flash.success, receipt: flash.receipt });
        if (flash?.error) incoming.push({ id: Date.now() + 1, type: 'error', message: flash.error });
        if (incoming.length === 0) {
            if (isPos) setToasts([]);
            return;
        }

        setToasts((current) => [...(isPos ? [] : current), ...incoming]);
        const timer = setTimeout(
            () => {
                setToasts((current) => current.filter((t) => !incoming.some((i) => i.id === t.id)));
            },
            incoming.some((t) => t.receipt) ? 12000 : 4000,
        );

        return () => clearTimeout(timer);
    }, [flash, isPos]);

    // Cerrar un aviso con la X
    const dismiss = (id: number) => setToasts((current) => current.filter((t) => t.id !== id));

    if (isPos && toasts[0]?.type === 'success') {
        const sale = toasts[0];
        return <SaleDoneBanner message={sale.message} receipt={sale.receipt} onClose={() => dismiss(sale.id)} />;
    }

    return (
        <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-full max-w-sm flex-col gap-2">
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    role="status"
                    className="bg-background animate-in slide-in-from-bottom-4 fade-in pointer-events-auto flex items-start gap-3 rounded-lg border p-4 shadow-lg"
                >
                    {toast.type === 'success' ? (
                        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
                    ) : (
                        <XCircle className="mt-0.5 size-5 shrink-0 text-red-500" />
                    )}
                    <div className="flex-1 text-sm">
                        <p>{toast.message}</p>
                        {toast.receipt && (
                            <a
                                href={toast.receipt}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary mt-2 inline-flex items-center gap-1.5 font-medium hover:underline"
                            >
                                <Printer className="size-4" /> Imprimir recibo
                            </a>
                        )}
                    </div>
                    <button onClick={() => dismiss(toast.id)} className="text-muted-foreground hover:text-foreground" aria-label="Cerrar">
                        <X className="size-4" />
                    </button>
                </div>
            ))}
        </div>
    );
}
