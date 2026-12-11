/**
 * AVISO DE ERRORES DE LA OPERACIÓN. Los servicios (LoanService, PawnService…) rechazan con errores en claves como
 * `loan`, `cash_register`, `amount`, `pawn`: este recuadro los muestra arriba de la página o del formulario.
 *
 *   <ErrorsAlert keys={['loan', 'cash_register']} />   → solo esas claves
 *   <ErrorsAlert />                                     → todas las de OPERATION_KEYS
 */
import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';

/** Claves de error que no pertenecen a un campo del formulario sino a la operación. */
export const OPERATION_KEYS = ['loan', 'cash_register', 'payment', 'pawn', 'settlement', 'sale', 'items', 'customer', 'product', 'previous_loan_id'];

export function ErrorsAlert({ keys = OPERATION_KEYS, className }: { keys?: string[]; className?: string }) {
    const errors = (usePage<SharedData>().props.errors ?? {}) as Record<string, string>;
    const messages = keys.map((key) => errors[key]).filter(Boolean);

    if (messages.length === 0) return null;

    return (
        <div
            role="alert"
            className={`flex gap-3 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200 ${className ?? ''}`}
        >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
                {messages.map((message, i) => (
                    <p key={i}>{message}</p>
                ))}
            </div>
        </div>
    );
}

/** Aviso de "no tienes caja abierta" con enlace a Cajas. */
export function NoCashRegisterNotice({ action = 'registrar movimientos de dinero' }: { action?: string }) {
    return (
        <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>
                No tienes una caja abierta. Para {action} pide que te abran una en{' '}
                <a href={route('admin.cash.index')} className="font-medium underline">
                    Cajas
                </a>
                .
            </p>
        </div>
    );
}
