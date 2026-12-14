import { Field } from '@/components/admin/common/field';
import { Input } from '@/components/ui/input';

interface SalePriceFieldProps {
    id: string;
    label: string;
    value: string;
    onChange: (price: string) => void;
    error?: string;
    disabled?: boolean;
    autoFocus?: boolean;
}

export function SalePriceField({ id, label, value, onChange, error, disabled, autoFocus }: SalePriceFieldProps) {
    return (
        <Field htmlFor={id} label={label} required error={error} hint="Solo enteros desde Bs 1">
            <div className="relative">
                <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm">Bs</span>
                <Input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={999999999999}
                    step={1}
                    autoComplete="off"
                    required
                    disabled={disabled}
                    autoFocus={autoFocus}
                    className="num h-10 pl-10 text-right font-semibold"
                    value={value}
                    onKeyDown={(event) => {
                        if (['e', 'E', '+', '-', '.', ','].includes(event.key)) event.preventDefault();
                    }}
                    onPaste={(event) => {
                        if (!/^\d+$/.test(event.clipboardData.getData('text'))) event.preventDefault();
                    }}
                    onChange={({ target }) => {
                        if (target.value === '' || (target.validity.valid && /^[1-9]\d*$/.test(target.value))) onChange(target.value);
                    }}
                />
            </div>
        </Field>
    );
}
