/**
 * CAMPO DE FORMULARIO: etiqueta + control + ayuda + error, siempre con el mismo espaciado.
 *   <Field label="Monto" htmlFor="amount" required error={errors.amount} hint="Bs">
 *       <Input id="amount" … />
 *   </Field>
 * required: muestra el asterisco rojo de campo obligatorio (marcarlo cuando el servidor lo exige).
 */
import InputError from '@/components/shared/input-error';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps {
    label: React.ReactNode;
    htmlFor?: string;
    error?: string;
    hint?: React.ReactNode;
    /** Campo obligatorio: asterisco rojo junto a la etiqueta */
    required?: boolean;
    className?: string;
    children: React.ReactNode;
}

/** Asterisco rojo de campo obligatorio. Uso suelto: <label>Monto <RequiredMark /></label> */
export function RequiredMark() {
    return (
        <span aria-hidden="true" className="font-semibold text-red-600 dark:text-red-400">
            *
        </span>
    );
}

export function Field({ label, htmlFor, error, hint, required, className, children }: FieldProps) {
    return (
        <div className={cn('grid content-start gap-1.5', className)}>
            <Label htmlFor={htmlFor}>
                {label}
                {required && (
                    <>
                        {' '}
                        <RequiredMark />
                    </>
                )}
            </Label>
            {children}
            {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
            <InputError message={error} />
        </div>
    );
}

/** Interruptor sí/no con texto (checkbox nativo con estilo). */
export function Toggle({ checked, onChange, label, id }: { checked: boolean; onChange: (value: boolean) => void; label: string; id?: string }) {
    return (
        <label htmlFor={id} className="flex cursor-pointer items-center gap-2.5 text-sm select-none">
            <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
            <span className="bg-muted-foreground/30 peer-checked:bg-primary peer-focus-visible:ring-ring/40 relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4" />
            {label}
        </label>
    );
}
