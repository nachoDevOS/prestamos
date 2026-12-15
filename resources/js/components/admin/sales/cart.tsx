import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { Panel } from '@/components/admin/dashboard/panel';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type SaleProduct } from '@/types/admin/lending';
import { Banknote, Boxes, CornerDownLeft, Hash, Package, Search, ShoppingCart, Tag, Trash2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

function ProductPhoto({ product, className }: { product: SaleProduct; className: string }) {
    const imageUrl = useStorageUrl();
    const [failed, setFailed] = useState(false);

    return (
        <span className={cn('bg-muted text-muted-foreground relative grid shrink-0 place-items-center overflow-hidden', className)}>
            {product.photo && !failed ? (
                <img
                    src={imageUrl(product.photo) ?? ''}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-contain"
                    onError={() => setFailed(true)}
                />
            ) : (
                <Package className="size-4" strokeWidth={1.25} />
            )}
        </span>
    );
}

export function ProductResult({ product, inCart }: { product: SaleProduct; inCart: boolean }) {
    return (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 sm:flex">
            <ProductPhoto product={product} className="size-16 rounded-md border" />
            <div className="grid min-w-0 flex-1 gap-1 text-left">
                <p className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5 leading-tight">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Tag className="text-primary size-4 shrink-0" />
                        <span className="text-foreground/70">Artículo:</span>
                        <strong className="truncate text-base leading-tight">{product.name}</strong>
                    </span>
                    {product.category && (
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Boxes className="text-primary size-4 shrink-0" />
                            <span className="text-foreground/70">Categoría:</span>
                            <span className="truncate font-semibold">{product.category}</span>
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                        <Hash className="text-primary size-4" />
                        <span className="text-foreground/70">N°:</span>
                        <span className="font-semibold">{product.number}</span>
                    </span>
                    <ToneBadge tone={product.origin_tone}>{product.origin_label}</ToneBadge>
                </p>
                {product.description && <p className="text-foreground/75 truncate">{product.description}</p>}
                <p className="flex flex-wrap items-center gap-1.5">
                    <Banknote className="text-primary size-4" />
                    <span className="text-foreground/70">Precio:</span>
                    <span className="num font-semibold">{money(product.sale_price)}</span>
                </p>
            </div>
            <div className="col-span-full flex shrink-0 flex-wrap items-center justify-between gap-1 text-right text-xs sm:flex-col sm:items-end">
                <span className="num text-muted-foreground">
                    Cantidad en lote: <span className="text-foreground font-semibold">{product.quantity}</span>
                </span>
                <span className="text-primary flex items-center gap-1.5 font-medium">
                    {inCart ? (
                        'En el carrito'
                    ) : (
                        <>
                            Agregar <kbd className="bg-muted text-muted-foreground rounded border px-1 text-[9px] font-medium">Enter</kbd>
                        </>
                    )}
                </span>
            </div>
        </div>
    );
}

function EmptyCart() {
    const tips: { icon: LucideIcon; title: string; text: string }[] = [
        { icon: Search, title: 'Busca', text: 'por nombre o descripción' },
        { icon: Hash, title: 'Escribe el N°', text: 'del artículo para agregarlo directo' },
        { icon: CornerDownLeft, title: 'Enter', text: 'agrega el primer resultado' },
    ];
    return (
        <div className="flex h-full min-h-72 flex-col items-center justify-center gap-5 p-6 text-center">
            <div className="relative">
                <div className="bg-primary/20 absolute inset-0 animate-pulse rounded-full blur-xl motion-reduce:animate-none" />
                <span className="from-primary relative flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br to-sky-500 text-white shadow-lg shadow-sky-500/30">
                    <ShoppingCart className="size-7" />
                </span>
            </div>
            <div>
                <p className="font-display text-lg font-semibold">Listo para vender</p>
                <p className="text-muted-foreground text-sm">Agrega artículos al carrito para empezar.</p>
            </div>
            <div className="grid w-full max-w-xl gap-2 sm:grid-cols-3">
                {tips.map(({ icon: Icon, title, text }) => (
                    <div key={title} className="bg-muted/40 ring-border rounded-lg p-3 text-left ring-1">
                        <Icon className="text-primary mb-1.5 size-4" />
                        <p className="text-sm font-medium">{title}</p>
                        <p className="text-muted-foreground text-xs">{text}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

interface CartProps {
    items: SaleProduct[];
    lastAdded: string | null;
    onRemove: (code: string) => void;
    onClear: () => void;
}

export function Cart({ items, lastAdded, onClear, onRemove }: CartProps) {
    const [clearing, setClearing] = useState(false);
    return (
        <Panel className="flex-1 overflow-hidden">
            {!items.length ? (
                <EmptyCart />
            ) : (
                <>
                    <div className="flex items-center justify-between border-b px-4 py-2.5">
                        <p className="flex items-center gap-2 text-sm font-semibold">
                            <ShoppingCart className="text-primary size-4" /> Carrito
                            <span className="bg-primary/10 text-primary num rounded-full px-2 py-0.5 text-xs">
                                {items.length} {items.length === 1 ? 'artículo' : 'artículos'}
                            </span>
                        </p>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setClearing(true)}
                        >
                            <Trash2 /> Vaciar
                        </Button>
                    </div>
                    <div className="text-muted-foreground hidden grid-cols-[1fr_9.5rem_2rem] gap-4 border-b px-4 py-1.5 text-[11px] font-medium tracking-wide uppercase sm:grid">
                        <span>Artículo</span>
                        <span className="text-right">Precio</span>
                    </div>
                    <ul className="divide-y">
                        {items.map((item, index) => (
                            <li
                                key={item.code}
                                className="group animate-in fade-in slide-in-from-top-1 hover:bg-muted/30 relative grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors duration-200 sm:grid-cols-[1fr_9.5rem_2rem]"
                            >
                                {lastAdded === item.code && (
                                    <span
                                        aria-hidden
                                        className="bg-primary/15 animate-out fade-out fill-mode-forwards pointer-events-none absolute inset-0 duration-1000 motion-reduce:hidden"
                                    />
                                )}
                                <div className="flex min-w-0 items-center gap-3">
                                    <span className="bg-primary/10 text-primary num hidden size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold sm:flex">
                                        {index + 1}
                                    </span>
                                    <ProductPhoto product={item} className="size-12 rounded-xl" />
                                    <div className="grid min-w-0 gap-1">
                                        <p className="truncate text-[15px] leading-tight font-semibold">{item.name}</p>
                                        <p className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                                            {item.origin_label && <ToneBadge tone={item.origin_tone}>{item.origin_label}</ToneBadge>}
                                            <span className="truncate">{[item.number, item.category].filter(Boolean).join(' · ')}</span>
                                        </p>
                                    </div>
                                </div>
                                <span className="num text-right font-bold max-sm:col-span-full max-sm:row-start-2">{money(item.sale_price)}</span>
                                <Button
                                    variant="ghost"
                                    type="button"
                                    size="icon"
                                    className="hover:text-destructive transition-opacity sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                                    aria-label={'Quitar ' + item.name}
                                    onClick={() => onRemove(item.code)}
                                >
                                    <Trash2 />
                                </Button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <ConfirmDialog
                open={clearing}
                title="¿Vaciar el carrito?"
                description="Se quitarán todos los artículos y los datos del cobro."
                confirmLabel="Vaciar"
                destructive
                onClose={() => setClearing(false)}
                onConfirm={(done) => {
                    onClear();
                    done();
                }}
            />
        </Panel>
    );
}
