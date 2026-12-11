/**
 * CONTEO DE BILLETES Y MONEDAS para abrir y cerrar caja.
 *   <DenominationCounter denominations={['200', '100', …]} value={breakdown} onChange={setBreakdown} />
 * value: { '200': 3, '100': 5, … } (cantidad de cada uno). countTotal(value) da el total en Bs.
 */
import { Input } from '@/components/ui/input';
import { money } from '@/lib/money';

export type Breakdown = Record<string, string>;

/** Total contado, en Bs (se calcula en centavos para no perder decimales). */
export function countTotal(breakdown: Breakdown): number {
    return (
        Object.entries(breakdown).reduce(
            (total, [denomination, quantity]) => total + Math.round(parseFloat(denomination) * 100) * (parseInt(quantity) || 0),
            0,
        ) / 100
    );
}

export function DenominationCounter({
    denominations,
    value,
    onChange,
}: {
    denominations: string[];
    value: Breakdown;
    onChange: (value: Breakdown) => void;
}) {
    return (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {denominations.map((denomination) => {
                const quantity = parseInt(value[denomination] ?? '') || 0;
                const isCoin = parseFloat(denomination) < 10;

                return (
                    <label key={denomination} className="flex items-center gap-2">
                        <span
                            className={
                                isCoin
                                    ? 'num flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[11px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                                    : 'num flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-xs font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200'
                            }
                        >
                            {parseFloat(denomination) < 1 ? `${Math.round(parseFloat(denomination) * 100)}c` : denomination}
                        </span>
                        <Input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={value[denomination] ?? ''}
                            onChange={(e) => onChange({ ...value, [denomination]: e.target.value })}
                            placeholder="0"
                            className="num h-9 w-16 px-2"
                            aria-label={`Cantidad de ${denomination}`}
                        />
                        <span className="num text-muted-foreground truncate text-xs">
                            {quantity > 0 ? money(quantity * parseFloat(denomination), false) : ''}
                        </span>
                    </label>
                );
            })}
        </div>
    );
}
