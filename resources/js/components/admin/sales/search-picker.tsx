import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { LoaderCircle, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';

interface Props<T> {
    endpoint: 'admin.pos.search' | 'admin.pos.customers';
    inputRef?: Ref<HTMLInputElement>;
    placeholder: string;
    disabled?: boolean;
    onPick: (item: T) => void;
    isDisabled?: (item: T) => boolean;
    renderItem: (item: T, disabled: boolean) => ReactNode;
}

export function SearchPicker<T extends { code: string }>({ endpoint, inputRef, placeholder, disabled, onPick, isDisabled, renderItem }: Props<T>) {
    const id = useId();
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [results, setResults] = useState<T[] | null>(null);
    const [error, setError] = useState('');
    const pendingEnter = useRef(false);
    const term = query.trim();
    const visible = open && !!term && !disabled;
    const products = endpoint === 'admin.pos.search';

    useEffect(() => {
        if (!visible) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            let message = 'No se pudo realizar la búsqueda.';
            try {
                const response = await fetch(route(endpoint, { q: term }), { headers: { Accept: 'application/json' }, signal: controller.signal });
                if (!response.ok) {
                    if (response.status === 403 && products) message = 'Revisá que tu caja siga abierta.';
                    throw new Error(message);
                }
                const data: T[] = await response.json();
                if (!controller.signal.aborted) setResults(data);
            } catch {
                if (!controller.signal.aborted) {
                    setError(message);
                    setResults([]);
                }
            }
        }, 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [visible, term, endpoint, products]);

    function close() {
        setOpen(false);
        pendingEnter.current = false;
        setActive(0);
        setResults(null);
        setError('');
    }

    function pick(item: T) {
        if (isDisabled?.(item)) return;
        onPick(item);
        setQuery('');
        close();
    }

    useEffect(() => {
        if (pendingEnter.current && results) {
            pendingEnter.current = false;
            if (results[0]) pick(results[0]);
        }
    });

    function navigate(event: KeyboardEvent<HTMLInputElement>) {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') close();
        if (event.key === 'Enter') {
            event.preventDefault();
            if (!term) return;
            setOpen(true);
            if (!results) pendingEnter.current = true;
            else if (results[active]) pick(results[active]);
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            if (!results?.length) return;
            const next = Math.max(0, Math.min(results.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
            setActive(next);
            document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' });
        }
    }

    return (
        <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
                ref={inputRef}
                role="combobox"
                aria-label={placeholder}
                aria-autocomplete="list"
                aria-expanded={visible}
                aria-controls={id}
                aria-activedescendant={visible && results?.[active] ? id + '-' + active : undefined}
                autoFocus
                autoComplete="off"
                disabled={disabled}
                maxLength={100}
                placeholder={placeholder}
                value={query}
                className="focus-visible:border-primary focus-visible:ring-primary/20 h-9 px-9 max-md:h-11"
                onChange={(e) => {
                    if (term !== e.target.value.trim()) close();
                    setQuery(e.target.value);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onBlur={close}
                onKeyDown={navigate}
            />
            {visible && !results && <LoaderCircle className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin" />}
            {visible && (
                <div
                    role="listbox"
                    id={id}
                    className={cn(
                        'bg-popover text-popover-foreground absolute z-50 mt-1 w-full divide-y overflow-y-auto overscroll-contain rounded-md border shadow-lg',
                        products ? 'max-h-[min(36rem,60dvh)]' : 'max-h-64',
                    )}
                >
                    {!results ? (
                        <div aria-label="Buscando" className="animate-pulse space-y-2 p-3">
                            <div className="bg-muted h-4 w-2/3 rounded" />
                            <div className="bg-muted h-3 w-1/2 rounded" />
                        </div>
                    ) : !results.length ? (
                        <p role="status" className="text-muted-foreground px-3 py-4 text-center text-sm break-words">
                            {error || (products ? 'No hay artículos disponibles con «' + term + '»' : 'No hay clientes con «' + term + '»')}
                        </p>
                    ) : (
                        results.map((item, index) => {
                            const blocked = !!isDisabled?.(item);
                            return (
                                <div
                                    id={id + '-' + index}
                                    key={item.code}
                                    role="option"
                                    aria-selected={active === index}
                                    aria-disabled={blocked}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onMouseMove={() => setActive(index)}
                                    onClick={() => pick(item)}
                                    className={cn(
                                        'block w-full px-3 py-2 text-left text-sm',
                                        active === index && 'bg-muted',
                                        blocked ? 'cursor-not-allowed' : 'cursor-pointer',
                                    )}
                                >
                                    {renderItem(item, blocked)}
                                </div>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}
