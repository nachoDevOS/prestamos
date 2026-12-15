import { type PaymentMethod } from '@/components/admin/common/payment-method-field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Banknote, QrCode, type LucideIcon } from 'lucide-react';

export function PayModePicker({ value, onChange }: { value: PaymentMethod; onChange: (value: PaymentMethod) => void }) {
    const modes: { key: PaymentMethod; label: string; icons: LucideIcon[] }[] = [
        { key: 'cash', label: 'Efectivo', icons: [Banknote] },
        { key: 'qr', label: 'QR', icons: [QrCode] },
        { key: 'mixed', label: 'Mixto', icons: [QrCode, Banknote] },
    ];

    return (
        <div role="radiogroup" aria-label="Forma de pago" className="bg-muted/60 grid grid-cols-3 gap-1 rounded-lg p-1">
            {modes.map(({ key, label, icons }) => {
                const selected = key === value;
                return (
                    <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChange(key)}
                        className={cn(
                            'flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-all duration-150',
                            selected ? 'bg-card text-primary shadow-sm ring-1 ring-black/5' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <span className="flex -space-x-0.5">
                            {icons.map((Icon, i) => (
                                <Icon key={i} className="size-3.5" />
                            ))}
                        </span>
                        {label}
                    </button>
                );
            })}
        </div>
    );
}

/** Monto en Bs en una fila: nombre a la izquierda, campo a la derecha. */
export function MoneyField({
    label,
    value,
    onChange,
    inputRef,
    invalid,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    inputRef?: React.Ref<HTMLInputElement>;
    invalid?: boolean;
}) {
    return (
        <label className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground text-sm">{label}</span>
            <span className="relative w-36">
                <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs">Bs</span>
                <Input
                    ref={inputRef}
                    type="text"
                    maxLength={15}
                    inputMode="decimal"
                    value={value}
                    onChange={(e) => onChange(e.target.value.replace(',', '.'))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0.00"
                    aria-label={label}
                    aria-invalid={invalid}
                    className={cn('num h-9 pl-8 text-right font-semibold max-md:h-11', invalid && 'border-red-400 focus-visible:ring-red-300')}
                />
            </span>
        </label>
    );
}

export function QuickAmount({ label, onClick, highlight }: { label: string; onClick: () => void; highlight?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'num rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 transition-colors active:scale-95',
                highlight ? 'bg-primary/10 text-primary ring-primary/20 hover:bg-primary/15' : 'bg-card ring-border hover:bg-muted',
            )}
        >
            {label}
        </button>
    );
}
