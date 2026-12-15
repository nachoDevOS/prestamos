import { NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { PageHeader } from '@/components/admin/common/page-header';
import { ToneBadge } from '@/components/admin/common/tone-badge';
import { Cart, ProductResult } from '@/components/admin/sales/cart';
import { Checkout } from '@/components/admin/sales/checkout';
import { SearchPicker } from '@/components/admin/sales/search-picker';
import { Button } from '@/components/ui/button';
import AdminLayout from '@/layouts/admin/admin-layout';
import { type SharedData } from '@/types';
import { type OpenCashRegister, type SaleProduct } from '@/types/admin/lending';
import { Head, Link, router, usePage, useRemember } from '@inertiajs/react';
import { RefreshCw, ShoppingCart } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
    cashRegister: OpenCashRegister;
    initialCart: SaleProduct[];
    unavailableCount: number;
}

/** Inertia conserva el historial, pero limpia el estado recordado al recargar con F5. */
function restoredCart(key: string, initialCart: SaleProduct[]): SaleProduct[] {
    try {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        const saved = sessionStorage.getItem(key);
        if (saved && navigation?.type === 'reload' && navigation.name === window.location.href) return JSON.parse(saved);
    } catch {
        return initialCart;
    }
    return initialCart;
}

export default function Pos({ cashRegister, initialCart, unavailableCount }: Props) {
    const { auth } = usePage<SharedData>().props;
    const key = 'pos-cart-' + cashRegister?.code;
    const [initial] = useState(() => (cashRegister ? restoredCart(key, initialCart) : initialCart));
    const [cart, setCart] = useRemember(initial, key);
    const [missing, setMissing] = useState(unavailableCount);
    const [lastAdded, setLastAdded] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [checkoutKey, setCheckoutKey] = useState(0);
    const search = useRef<HTMLInputElement>(null);
    const amount = useRef<HTMLInputElement>(null);
    const charge = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!cashRegister) return;
        try {
            sessionStorage.setItem(key, JSON.stringify(cart));
        } catch {
            // Si el navegador bloquea el almacenamiento, sigue disponible el historial de Inertia.
        }
    }, [key, cart, cashRegister]);

    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (event.key !== 'F2' && event.key !== 'F4') return;
            event.preventDefault();
            const target = event.key === 'F2' ? search.current : (amount.current ?? charge.current);
            target?.focus();
            if (target instanceof HTMLInputElement) target.select();
        }
        window.addEventListener('keydown', shortcut);
        return () => window.removeEventListener('keydown', shortcut);
    }, []);

    function clearSale() {
        setCart([]);
        setMissing(0);
        setLastAdded(null);
        setCheckoutKey((n) => n + 1);
        requestAnimationFrame(() => search.current?.focus());
    }

    function addItem(product: SaleProduct) {
        if (cart.some((item) => item.code === product.code)) return;
        setCart([...cart, product]);
        setLastAdded(product.code);
        setMissing(0);
    }

    function refreshCart() {
        setRefreshing(true);
        router.get(
            route('admin.pos'),
            { cart: cart.map((item) => item.code) },
            {
                preserveState: true,
                replace: true,
                onSuccess: (page) => {
                    setCart(page.props.initialCart as SaleProduct[]);
                    setLastAdded(null);
                    setMissing(Number(page.props.unavailableCount));
                    setCheckoutKey((n) => n + 1);
                },
                onFinish: () => setRefreshing(false),
            },
        );
    }

    return (
        <AdminLayout breadcrumbs={[{ title: 'Punto de venta', href: route('admin.pos') }]}>
            <Head title="Punto de venta" />
            <fieldset
                disabled={processing || refreshing}
                className="grid w-full min-w-0 flex-1 content-start items-start gap-6 p-4 md:p-6 lg:grid-cols-[1fr_400px]"
            >
                <div className="flex min-w-0 flex-col gap-4">
                    <PageHeader
                        className="flex-row flex-wrap items-center justify-between gap-2"
                        title={
                            <span className="flex items-center gap-3 font-semibold">
                                <span className="from-primary flex size-10 items-center justify-center rounded-xl bg-gradient-to-br to-sky-500 text-white shadow-md shadow-sky-500/25">
                                    <ShoppingCart className="size-5" />
                                </span>
                                Punto de venta
                            </span>
                        }
                        actions={
                            cashRegister && (
                                <Link
                                    href={route('admin.cash.index')}
                                    className="text-muted-foreground bg-card ring-border hover:text-foreground flex max-w-full items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 transition-colors"
                                >
                                    <span className="max-w-[min(48vw,14rem)] truncate">
                                        Caja {cashRegister.number} · {auth.user.name}
                                    </span>
                                    <ToneBadge
                                        dot
                                        tone="blue"
                                        className="bg-transparent p-0 text-sm font-normal text-inherit ring-0 dark:bg-transparent dark:text-inherit"
                                    >
                                        Abierta
                                    </ToneBadge>
                                </Link>
                            )
                        }
                    />
                    {!cashRegister && <NoCashRegisterNotice action="vender" />}
                    <SearchPicker<SaleProduct>
                        key={checkoutKey}
                        inputRef={search}
                        endpoint="admin.pos.search"
                        disabled={!cashRegister}
                        placeholder="Buscar por nombre, número o descripción… (F2)"
                        onPick={addItem}
                        isDisabled={(product) => cart.some((item) => item.code === product.code)}
                        renderItem={(product, inCart) => <ProductResult product={product} inCart={inCart} />}
                    />
                    {missing > 0 && (
                        <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                            {missing === 1 ? 'Se quitó un artículo no disponible.' : 'Se quitaron ' + missing + ' artículos no disponibles.'} Revisá
                            el carrito.
                        </p>
                    )}
                    <Cart
                        items={cart}
                        lastAdded={lastAdded}
                        onClear={clearSale}
                        onRemove={(code) => (cart.length === 1 ? clearSale() : setCart(cart.filter((item) => item.code !== code)))}
                    />
                </div>
                <Checkout
                    key={checkoutKey}
                    cart={cart}
                    register={cashRegister?.code}
                    amountRef={amount}
                    chargeRef={charge}
                    onProcessing={setProcessing}
                    onSold={clearSale}
                    refresh={
                        <Button type="button" variant="outline" onClick={refreshCart}>
                            <RefreshCw /> Actualizar carrito
                        </Button>
                    }
                />
            </fieldset>
        </AdminLayout>
    );
}
