/**
 * BUSCADOR DE CLIENTE para préstamos y empeños: escribe nombre o CI y elige de la lista.
 * Pide los resultados a /admin/customers-search (CustomerController@search).
 *
 *   <CustomerPicker value={customer} onChange={setCustomer} />
 */
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { Input } from '@/components/ui/input';
import { money } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { LoaderCircle, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface PickedCustomer {
    code: string;
    full_name: string;
    document: string;
    photo_thumb: string | null;
    full_phone: string | null;
    active_loans: { code: string; number: string; balance: string }[];
}

interface CustomerPickerProps {
    value: PickedCustomer | null;
    onChange: (customer: PickedCustomer | null) => void;
    placeholder?: string;
    /** Código de cliente que no se puede elegir (ej: el titular al elegir garante) */
    exclude?: string;
    id?: string;
    /** Muestra al cliente elegido en una sola línea baja */
    compact?: boolean;
}

export function CustomerPicker({ value, onChange, placeholder = 'Nombre o CI del cliente…', exclude, id, compact = false }: CustomerPickerProps) {
    const imageUrl = useStorageUrl();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<PickedCustomer[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    // Busca 300 ms después de dejar de escribir
    useEffect(() => {
        if (query.trim().length < 2) {
            setResults([]);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            setLoading(true);
            fetch(route('admin.customers.search', { q: query.trim() }), { headers: { Accept: 'application/json' }, signal: controller.signal })
                .then((response) => response.json())
                .then((data: PickedCustomer[]) => {
                    setResults(data.filter((c) => c.code !== exclude));
                    setOpen(true);
                })
                .catch(() => undefined)
                .finally(() => setLoading(false));
        }, 300);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [query, exclude]);

    // Cierra la lista al tocar afuera
    useEffect(() => {
        const close = (event: MouseEvent) => {
            if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    if (value) {
        return (
            <div className={cn('bg-muted/40 flex items-center gap-3 rounded-lg border', compact ? 'px-2 py-1.5' : 'p-3')}>
                <CustomerAvatar name={value.full_name} src={imageUrl(value.photo_thumb)} className={compact ? 'size-8' : 'size-11'} />
                <div className={cn('min-w-0 flex-1', compact && 'flex flex-wrap items-baseline gap-x-2 text-sm')}>
                    <p className="truncate font-medium">{value.full_name}</p>
                    <p className="text-muted-foreground text-xs">
                        CI {value.document}
                        {value.full_phone && ` · ${value.full_phone}`}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => onChange(null)}
                    className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1.5"
                    aria-label="Cambiar cliente"
                >
                    <X className="size-4" />
                </button>
            </div>
        );
    }

    return (
        <div ref={box} className="relative">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
                id={id}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results.length > 0 && setOpen(true)}
                placeholder={placeholder}
                className="pl-9"
                autoComplete="off"
            />
            {loading && <LoaderCircle className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin" />}

            {open && query.trim().length >= 2 && (
                <div className="bg-popover absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-lg border p-1 shadow-lg">
                    {results.length === 0 && !loading && <p className="text-muted-foreground p-3 text-sm">Sin resultados para “{query}”.</p>}
                    {results.map((customer) => (
                        <button
                            key={customer.code}
                            type="button"
                            onClick={() => {
                                onChange(customer);
                                setQuery('');
                                setOpen(false);
                            }}
                            className="hover:bg-muted flex w-full items-center gap-3 rounded-md p-2 text-left"
                        >
                            <CustomerAvatar name={customer.full_name} src={imageUrl(customer.photo_thumb)} className="size-9" />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">{customer.full_name}</p>
                                <p className="text-muted-foreground text-xs">CI {customer.document}</p>
                            </div>
                            {customer.active_loans.length > 0 && (
                                <span className="shrink-0 text-right text-[11px] text-amber-700 dark:text-amber-400">
                                    {customer.active_loans.length} vigente{customer.active_loans.length > 1 ? 's' : ''}
                                    <br />
                                    {money(customer.active_loans.reduce((t, l) => t + parseFloat(l.balance), 0))}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
