/**
 * PESTAÑAS SIMPLES (botones en fila) para cambiar de vista dentro de una página.
 *   <Segmented value={tab} onChange={setTab} options={[{ id: 'schedule', name: 'Cronograma', count: 24 }, …]} />
 */
import { cn } from '@/lib/utils';

interface SegmentedOption<T extends string> {
    id: T;
    name: string;
    count?: number;
}

export function Segmented<T extends string>({
    value,
    onChange,
    options,
    className,
}: {
    value: T;
    onChange: (value: T) => void;
    options: SegmentedOption<T>[];
    className?: string;
}) {
    return (
        <div role="tablist" className={cn('flex gap-1 overflow-x-auto border-b px-3', className)}>
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={value === option.id}
                    onClick={() => onChange(option.id)}
                    className={cn(
                        '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                        value === option.id ? 'border-primary text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent',
                    )}
                >
                    {option.name}
                    {option.count !== undefined && <span className="bg-muted num rounded-full px-1.5 py-px text-[11px]">{option.count}</span>}
                </button>
            ))}
        </div>
    );
}
