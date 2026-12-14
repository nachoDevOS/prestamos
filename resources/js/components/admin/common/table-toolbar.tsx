/**
 * BARRA DE ARRIBA DE LAS TABLAS: "Mostrar [10] registros" + filtros a la izquierda, buscador a la derecha.
 * La usa Usuarios; cualquier tabla nueva puede usarla igual.
 *
 * Uso:
 *   <TableToolbar
 *       perPage={Number(filters.per_page ?? 10)}
 *       onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
 *       search={filters.search ?? ''}
 *       onSearch={(search) => applyFilters({ search })}
 *       searchPlaceholder="Buscar..."
 *   >
 *       ...selectores de filtro propios de la tabla (opcional)...
 *   </TableToolbar>
 *
 * Todo se resuelve en el SERVIDOR (Laravel): la tabla solo recibe la página que se está viendo.
 *
 * BUSCADOR: no busca con cada letra. Busca cuando:
 *   - se presiona Enter, o
 *   - se deja de escribir durante SEARCH_DELAY (3 segundos). Si se sigue escribiendo, la cuenta vuelve a empezar.
 */
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { CornerDownLeft, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** Opciones de "Mostrar N registros". Deben coincidir con PER_PAGE_OPTIONS en app/Http/Controllers/Controller.php */
export const PER_PAGE_OPTIONS = [10, 15, 25, 50, 100];

/** Milisegundos sin escribir antes de buscar solo (3 segundos). */
const SEARCH_DELAY = 3000;

/** Valor de la opción "Todos" en los selectores de filtro (significa: sin filtro). */
export const ALL = 'all';

interface TableToolbarProps {
    perPage: number;
    onPerPageChange: (perPage: number) => void;
    /** Búsqueda actual (la que ya se aplicó, viene de los filtros de la URL) */
    search: string;
    /** Se llama al presionar Enter o tras 3 s sin escribir, con el texto a buscar */
    onSearch: (value: string) => void;
    searchPlaceholder?: string;
    /** En escritorio, acerca los filtros al lado izquierdo del buscador. */
    filtersBySearch?: boolean;
    /** En móvil, deja el buscador a mano y agrupa las opciones bajo Filtros. */
    mobileFilterCount?: number;
    /** Filtros propios de cada tabla (ej: rol, estado) */
    children?: React.ReactNode;
}

export function TableToolbar({
    perPage,
    onPerPageChange,
    search,
    onSearch,
    searchPlaceholder = 'Buscar...',
    filtersBySearch = false,
    mobileFilterCount,
    children,
}: TableToolbarProps) {
    // Lo que el usuario está escribiendo (todavía no buscado)
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [text, setText] = useState(search);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Si la búsqueda cambia desde afuera (ej: al volver atrás en el navegador), el campo se actualiza
    useEffect(() => setText(search), [search]);

    // Espera 3 s sin escribir; cada letra nueva reinicia la espera
    useEffect(() => {
        if (text === search) return;
        timer.current = setTimeout(() => onSearch(text.trim()), SEARCH_DELAY);
        return () => clearTimeout(timer.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text]);

    // Enter: busca al instante (cancela la espera)
    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        clearTimeout(timer.current);
        if (text.trim() !== search) onSearch(text.trim());
    };

    const pending = text.trim() !== search;

    return (
        <div
            className={cn(
                'flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between',
                mobileFilterCount !== undefined && 'max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2',
            )}
        >
            {/* Izquierda: cuántos registros mostrar + filtros */}
            <div
                className={cn(
                    'flex flex-wrap items-center gap-2',
                    filtersBySearch && 'lg:flex-1',
                    mobileFilterCount !== undefined && 'max-md:order-last max-md:col-span-2 max-md:[&_button]:h-11',
                    mobileFilterCount !== undefined && !filtersOpen && 'max-md:hidden',
                )}
            >
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                    <span>Mostrar</span>
                    <Select value={String(perPage)} onValueChange={(value) => onPerPageChange(Number(value))}>
                        <SelectTrigger className="h-control w-[4.5rem]" aria-label="Registros por página">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {PER_PAGE_OPTIONS.map((n) => (
                                <SelectItem key={n} value={String(n)}>
                                    {n}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <span>registros</span>
                </div>
                {/* Filtros propios (en celular van de a dos por fila: app.css → .toolbar-filters) */}
                {children && (
                    <div
                        className={cn(
                            'toolbar-filters flex flex-wrap items-center gap-2',
                            filtersBySearch && 'lg:ml-auto lg:justify-end',
                            mobileFilterCount !== undefined && 'max-[480px]:grid-cols-1!',
                        )}
                    >
                        {children}
                    </div>
                )}
            </div>

            {/* Derecha: buscador (busca con Enter o tras 3 s sin escribir) */}
            <div className="relative w-full lg:w-80">
                <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                    enterKeyHint={mobileFilterCount !== undefined ? 'search' : undefined}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder={searchPlaceholder}
                    className={cn('h-control pr-16 pl-9', mobileFilterCount !== undefined && 'max-md:h-11 max-md:pr-2')}
                    aria-label="Buscar (presiona Enter)"
                />
                {/* Aviso "Enter" mientras hay texto sin buscar */}
                {pending && (
                    <kbd
                        className={cn(
                            'text-muted-foreground bg-muted pointer-events-none absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium',
                            mobileFilterCount !== undefined && 'max-md:hidden',
                        )}
                    >
                        Enter <CornerDownLeft className="size-3" />
                    </kbd>
                )}
            </div>
            {mobileFilterCount !== undefined && (
                <button
                    type="button"
                    aria-expanded={filtersOpen}
                    onClick={() => setFiltersOpen(!filtersOpen)}
                    className={cn(
                        'flex h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium md:hidden',
                        (filtersOpen || mobileFilterCount > 0) && 'border-primary/30 bg-primary/5 text-primary',
                    )}
                >
                    <SlidersHorizontal className="size-4" /> Filtros{mobileFilterCount > 0 && ` (${mobileFilterCount})`}
                </button>
            )}
        </div>
    );
}
