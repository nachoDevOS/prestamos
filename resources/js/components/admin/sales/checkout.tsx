import { EMPTY_PAYMENT, paymentProblem } from '@/components/admin/common/payment-method-field';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { MoneyField, PayModePicker, QuickAmount } from '@/components/admin/sales/payment-fields';
import { SearchPicker } from '@/components/admin/sales/search-picker';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money, sumMoney, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type CustomerBrief, type SaleProduct } from '@/types/admin/lending';
import { useForm } from '@inertiajs/react';
import { LoaderCircle, ShoppingCart, UserPlus, X } from 'lucide-react';
import { useState, type ReactNode, type Ref } from 'react';

type SaleCustomer = Pick<CustomerBrief, 'code' | 'full_name' | 'document' | 'photo_thumb'>;

function CustomerInfo({ customer }: { customer: SaleCustomer }) {
    const imageUrl = useStorageUrl();
    return (
        <div className="flex min-w-0 items-center gap-2">
            <CustomerAvatar name={customer.full_name} src={imageUrl(customer.photo_thumb)} className="size-7" />
            <div className="min-w-0">
                <p className="truncate font-medium">{customer.full_name}</p>
                <p className="text-muted-foreground num text-xs">CI {customer.document}</p>
            </div>
        </div>
    );
}

interface Props {
    cart: SaleProduct[];
    register?: string;
    amountRef: Ref<HTMLInputElement>;
    chargeRef: Ref<HTMLButtonElement>;
    onProcessing: (busy: boolean) => void;
    onSold: () => void;
    refresh: ReactNode;
}

const validAmount = (value: string) => value === '' || /^\d{1,12}(\.\d{1,2})?$/.test(value);

export function Checkout({ cart, register, amountRef, chargeRef, onProcessing, onSold, refresh }: Props) {
    const [customerOpen, setCustomerOpen] = useState(false);
    const { data, setData, post, transform, errors, clearErrors, processing } = useForm({
        buyer_name: '',
        customer: null as SaleCustomer | null,
        discount: '',
        ...EMPTY_PAYMENT,
    });
    const { customer } = data;
    const subtotal = sumMoney(cart.map((item) => item.sale_price));
    const total = Math.max(0, sumMoney([subtotal, -toNumber(data.discount)]));
    const mixed = data.method === 'mixed';
    const cash = data.method === 'cash';
    const amount = mixed ? data.qr_amount : data.cash_amount;
    const change = sumMoney([data.cash_amount, -total]);
    const payment = {
        method: data.method,
        cash_amount: mixed ? Math.max(0, sumMoney([total, -toNumber(data.qr_amount)])).toFixed(2) : '',
        qr_amount: mixed ? amount : '',
    };
    const invalidDiscount = !validAmount(data.discount) || (cart.length > 0 && total <= 0);
    const serverErrors: Record<string, string> = errors;
    const hasErrors = Object.keys(errors).length > 0;
    const needsRefresh = Object.keys(errors).some((key) => /^(items|expected_prices|register|cash_register)(\.|$)/.test(key));
    const blocker = !register
        ? 'Necesitás una caja abierta'
        : !cart.length
          ? 'Agrega al menos un artículo'
          : subtotal > 999999999999.99
            ? 'El subtotal supera el máximo por venta. Dividí los artículos en dos ventas.'
            : invalidDiscount
              ? 'El descuento debe ser positivo o cero, menor al subtotal y tener hasta dos decimales.'
              : !validAmount(amount)
                ? 'Ingresá un monto válido con hasta dos decimales.'
                : cash && change < 0
                  ? 'Falta ' + money(-change)
                  : paymentProblem(payment, total);

    function submit() {
        if (blocker || processing || hasErrors) return;
        transform(() => ({
            items: cart.map((item) => item.code),
            expected_prices: Object.fromEntries(cart.map((item) => [item.code, item.sale_price])),
            register,
            discount: data.discount || '0',
            customer: customer?.code ?? null,
            buyer_name: customer ? null : data.buyer_name.trim(),
            ...payment,
        }));
        post(route('admin.sales.store'), {
            replace: true,
            onStart: () => onProcessing(true),
            onSuccess: onSold,
            onFinish: () => onProcessing(false),
        });
    }

    function changeCustomer(value: SaleCustomer | null) {
        setData({ ...data, customer: value, buyer_name: '' });
        clearErrors('buyer_name', 'customer');
    }

    return (
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
            <Panel>
                <PanelHeader
                    className="gap-3 px-5 py-4"
                    title="Cliente"
                    description={customer ? undefined : 'Opcional · la venta sale a nombre de S/N.'}
                    aside={
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                if (customerOpen) changeCustomer(null);
                                setCustomerOpen(!customerOpen);
                            }}
                        >
                            {customerOpen ? (
                                <>
                                    <X /> Quitar
                                </>
                            ) : (
                                <>
                                    <UserPlus /> Agregar
                                </>
                            )}
                        </Button>
                    }
                />
                {customerOpen && (
                    <div className="animate-in fade-in slide-in-from-top-1 grid gap-3 p-4 duration-200">
                        {customer ? (
                            <div className="bg-primary/5 ring-primary/15 min-w-0 rounded-lg px-3 py-2 text-sm ring-1">
                                <CustomerInfo customer={customer} />
                            </div>
                        ) : (
                            <>
                                <SearchPicker<SaleCustomer>
                                    endpoint="admin.pos.customers"
                                    placeholder="Buscar cliente por nombre o CI…"
                                    onPick={changeCustomer}
                                    renderItem={(item) => <CustomerInfo customer={item} />}
                                />
                                <Input
                                    aria-label="Nombre libre"
                                    placeholder="O escribe el nombre del comprador"
                                    maxLength={120}
                                    value={data.buyer_name}
                                    onChange={(e) => {
                                        setData('buyer_name', e.target.value);
                                        clearErrors('buyer_name');
                                    }}
                                />
                            </>
                        )}
                    </div>
                )}
            </Panel>
            <Panel>
                <PanelHeader title="Cobro" className="px-5 py-4" />
                <div className="grid gap-4 p-4">
                    <div className="grid gap-1.5 text-sm">
                        <div className="flex items-baseline justify-between">
                            <span className="text-muted-foreground">Subtotal</span>
                            <span className="num font-medium">{money(subtotal)}</span>
                        </div>
                        {cart.length ? (
                            <MoneyField
                                label="Descuento"
                                value={data.discount}
                                invalid={invalidDiscount}
                                onChange={(discount) => {
                                    setData('discount', discount);
                                    clearErrors('discount');
                                }}
                            />
                        ) : (
                            <div className="text-muted-foreground flex items-baseline justify-between">
                                <span>Descuento</span>
                                <span className="num font-medium">{money(0)}</span>
                            </div>
                        )}
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 border-t pt-2.5">
                            <span className="font-semibold">Total</span>
                            <span key={total} className="num font-display animate-in fade-in text-2xl font-bold tracking-tight duration-200">
                                {money(total)}
                            </span>
                        </div>
                    </div>
                    <PayModePicker
                        value={data.method}
                        onChange={(method) => {
                            setData({ ...data, ...EMPTY_PAYMENT, method });
                            clearErrors('method', 'cash_amount', 'qr_amount');
                        }}
                    />
                    {(cash || mixed) && (
                        <div className="grid gap-2">
                            <MoneyField
                                label={cash ? 'Efectivo recibido' : 'Por QR'}
                                inputRef={amountRef}
                                value={amount}
                                invalid={!validAmount(amount) || (mixed && toNumber(amount) >= total && total > 0)}
                                onChange={(value) => {
                                    setData(mixed ? 'qr_amount' : 'cash_amount', value);
                                    clearErrors('cash_amount', 'qr_amount');
                                }}
                            />
                            {cash && total > 0 && (
                                <div className="flex flex-wrap justify-end gap-1">
                                    <QuickAmount label="Exacto" highlight onClick={() => setData('cash_amount', total.toFixed(2))} />
                                    {[10, 20, 50, 100, 200]
                                        .filter((bill) => bill > total)
                                        .map((bill) => (
                                            <QuickAmount key={bill} label={money(bill)} onClick={() => setData('cash_amount', String(bill))} />
                                        ))}
                                </div>
                            )}
                            {mixed && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">En efectivo</span>
                                    <span className="num font-semibold">{money(payment.cash_amount)}</span>
                                </div>
                            )}
                            {cash && total > 0 && change >= 0 && validAmount(amount) && (
                                <div className="animate-in fade-in flex items-baseline justify-between rounded-lg bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-400">
                                    <span className="text-sm font-medium">Vuelto</span>
                                    <span className="num text-lg font-bold">{money(change)}</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </Panel>
            <div className="grid gap-1.5">
                {Object.entries(serverErrors).map(([key, message]) => (
                    <InputError key={key} role="alert" message={message} />
                ))}
                {needsRefresh && refresh}
                <Button
                    ref={chargeRef}
                    type="button"
                    className="btn-brand h-10 w-full max-md:h-11"
                    disabled={processing || !!blocker || hasErrors}
                    onClick={submit}
                >
                    {processing ? <LoaderCircle className="animate-spin" /> : <ShoppingCart />} Cobrar {money(total)}
                </Button>
                {blocker && (
                    <p aria-live="polite" className="text-muted-foreground text-center text-xs">
                        {blocker}
                    </p>
                )}
            </div>
        </div>
    );
}
