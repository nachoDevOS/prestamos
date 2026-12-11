import { ErrorsAlert, NoCashRegisterNotice } from '@/components/admin/common/errors-alert';
import { Field } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { CustomerPicker, type PickedCustomer } from '@/components/admin/lending/customer-picker';
import {
    newPawnItem,
    pawnItemPayload,
    PawnItemRow,
    PawnItemsHeader,
    pawnItemTotals,
    type PawnItemForm,
} from '@/components/admin/lending/pawn-item-row';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money, sumMoney, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { type OpenCashRegister, type PawnCategoryOption } from '@/types/admin/lending';
import { Head, useForm } from '@inertiajs/react';
import { Calculator, Gem, LoaderCircle, Package, UserRound } from 'lucide-react';
import { FormEventHandler, useState } from 'react';

/*
 * PÁGINA: Nuevo empeño  (ruta /admin/pawns/create, permiso empenos.crear)
 * Props: PawnController@create. Se guarda con PawnController@store (sale efectivo de la caja del usuario).
 */

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Empeños', href: '/admin/pawns' },
    { title: 'Nuevo empeño', href: '/admin/pawns/create' },
];

interface Props {
    categories: PawnCategoryOption[];
    goldPrices: Record<string, string | number | null>;
    silverPrices: Record<string, string | number | null>;
    cashRegister: OpenCashRegister;
}

export default function PawnCreate({ categories, goldPrices, silverPrices, cashRegister }: Props) {
    const [customer, setCustomer] = useState<PickedCustomer | null>(null);
    // Hoy en la hora local (no UTC): valor inicial y tope de la fecha del préstamo
    const today = new Date().toLocaleDateString('en-CA');

    const { data, setData, post, transform, processing, errors } = useForm<{
        customer: string;
        term_months: string;
        disbursed_at: string;
        storage_location: string;
        notes: string;
        items: PawnItemForm[];
    }>({
        customer: '',
        term_months: '1',
        disbursed_at: today,
        storage_location: '',
        notes: '',
        items: [],
    });

    const categoryOf = (item: PawnItemForm) => categories.find((c) => String(c.id) === item.pawn_category_id);

    const updateItem = (index: number, changes: Partial<PawnItemForm>) =>
        setData(
            'items',
            data.items.map((item, i) => (i === index ? { ...item, ...changes } : item)),
        );

    const totals = data.items.map((item) => pawnItemTotals(item, categoryOf(item)));
    const appraised = sumMoney(totals.map((t) => t.appraised));
    const recommended = sumMoney(totals.map((t) => t.recommended));
    // Monto a entregar: la suma de lo que se presta por cada prenda
    const principal = sumMoney(data.items.map((item) => item.loan_amount));
    // Cada prenda: más de 0 y no más que su avalúo
    const invalidLoan = data.items.some((item, i) => toNumber(item.loan_amount) <= 0 || toNumber(item.loan_amount) > totals[i].appraised);
    // Cada prenda gana el interés de su categoría: la tasa del empeño es el promedio pesado por lo prestado (igual que PawnService)
    const loanCents = data.items.map((item) => Math.round(toNumber(item.loan_amount) * 100));
    const totalCents = loanCents.reduce((sum, cents) => sum + cents, 0);
    const weightedRate = data.items.reduce((sum, item, i) => sum + loanCents[i] * toNumber(categoryOf(item)?.monthly_interest_rate), 0);
    const rate = Math.round((weightedRate / Math.max(1, totalCents)) * 10000) / 10000;
    // Interés mensual redondeado a centavos × meses del plazo
    const monthlyInterest = Math.round((totalCents * rate) / 100) / 100;
    const totalInterest = monthlyInterest * Math.max(0, Math.trunc(toNumber(data.term_months)));

    // Quilataje y ley que vienen elegidos: 18 K y 925 si están en Configuración; si no, el primero de la lista
    const pickDefault = (prices: Record<string, unknown>, preferred: string) => (preferred in prices ? preferred : (Object.keys(prices)[0] ?? ''));
    const defaultMetal = { karat: pickDefault(goldPrices, '18'), silver_purity: pickDefault(silverPrices, '925') };

    const addItem = (categoryId: string) => {
        const category = categories.find((c) => String(c.id) === categoryId);
        if (category) setData('items', [...data.items, newPawnItem(category, defaultMetal)]);
    };

    const errorFor = (index: number, field: string) => (errors as Record<string, string>)[`items.${index}.${field}`];

    // Errores del servidor que no tienen un campo en pantalla (caja sin saldo, caja cerrada…): se muestran junto al botón
    const SHOWN_ERRORS = ['customer', 'disbursed_at', 'term_months', 'storage_location', 'notes', 'items', 'principal'];
    const ITEM_ERRORS = /^items\.\d+\.(description|pawn_category_id|weight_grams|karat|silver_purity|photo|appraised_value|quantity|loan_amount)$/;
    const otherErrors = Object.entries(errors as Record<string, string>)
        .filter(([key]) => !SHOWN_ERRORS.includes(key) && !ITEM_ERRORS.test(key))
        .map(([, message]) => message);

    // Saldo de la caja: el dinero del empeño sale de ahí
    const cashBalance = cashRegister?.balance !== undefined ? toNumber(cashRegister.balance) : null;
    const notEnoughCash = cashBalance !== null && principal > cashBalance;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        transform((form) => ({ ...form, principal: principal.toFixed(2), items: form.items.map(pawnItemPayload) }) as unknown as typeof form);
        post(route('admin.pawns.store'), { forceFormData: true });
    };

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Nuevo empeño" />
            <form onSubmit={submit} className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader icon={Gem} title="Nuevo empeño" />

                {!cashRegister && <NoCashRegisterNotice action="entregar el dinero del empeño" />}
                <ErrorsAlert />

                <Panel>
                    <PanelHeader icon={UserRound} title="Datos generales" />
                    <div className="grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_10rem_7rem_16rem]">
                        <Field label="Cliente" required htmlFor="customer" error={errors.customer} className="md:col-span-3 xl:col-span-1">
                            <CustomerPicker
                                id="customer"
                                compact
                                value={customer}
                                onChange={(picked) => {
                                    setCustomer(picked);
                                    setData('customer', picked?.code ?? '');
                                }}
                            />
                        </Field>
                        <Field
                            label="Fecha del préstamo"
                            required
                            htmlFor="disbursed_at"
                            error={errors.disbursed_at}
                            hint={data.disbursed_at && data.disbursed_at < today ? 'Fecha pasada: el interés corre desde ese día.' : undefined}
                        >
                            <Input
                                id="disbursed_at"
                                type="date"
                                max={today}
                                value={data.disbursed_at}
                                onChange={(e) => setData('disbursed_at', e.target.value)}
                            />
                        </Field>
                        <Field label="Plazo (meses)" required htmlFor="term_months" error={errors.term_months}>
                            <Input
                                id="term_months"
                                type="number"
                                min={1}
                                max={24}
                                value={data.term_months}
                                onChange={(e) => setData('term_months', e.target.value)}
                                className="num"
                            />
                        </Field>
                        <Field label="Ubicación en bóveda" htmlFor="storage_location" error={errors.storage_location}>
                            <Input
                                id="storage_location"
                                value={data.storage_location}
                                onChange={(e) => setData('storage_location', e.target.value)}
                                placeholder="Ej: Caja fuerte 2"
                            />
                        </Field>
                    </div>
                </Panel>

                <Panel>
                    <PanelHeader
                        icon={Package}
                        title="Prendas"
                        aside={
                            <SimpleSelect
                                options={categories}
                                value=""
                                onChange={addItem}
                                placeholder="+ Agregar prenda: elige el tipo"
                                className="w-full sm:w-72"
                            />
                        }
                    />
                    {data.items.length === 0 ? (
                        <div className="text-muted-foreground p-8 text-center text-sm">
                            Elige el tipo de prenda arriba para agregarla.
                            <InputError message={errors.items} />
                        </div>
                    ) : (
                        <div className="@container">
                            <PawnItemsHeader />
                            {data.items.map((item, index) => (
                                <PawnItemRow
                                    key={index}
                                    number={index + 1}
                                    item={item}
                                    category={categoryOf(item)}
                                    goldPrices={goldPrices}
                                    silverPrices={silverPrices}
                                    onChange={(changes) => updateItem(index, changes)}
                                    onRemove={() =>
                                        setData(
                                            'items',
                                            data.items.filter((_, i) => i !== index),
                                        )
                                    }
                                    errorFor={(field) => errorFor(index, field)}
                                />
                            ))}
                        </div>
                    )}
                    <div className="flex flex-wrap justify-end gap-x-8 gap-y-1 px-4 py-2.5 text-sm">
                        <p>
                            <span className="text-muted-foreground">Avalúo total (máximo a prestar)</span>{' '}
                            <span className="num font-semibold">{money(appraised)}</span>
                        </p>
                        <p>
                            <span className="text-muted-foreground">Recomendado</span>{' '}
                            <span className="num font-semibold text-emerald-700 dark:text-emerald-400">{money(recommended)}</span>
                        </p>
                    </div>
                </Panel>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <Panel className="p-4">
                        <Field label="Observaciones (opcional)" htmlFor="notes" error={errors.notes}>
                            <Textarea id="notes" rows={3} value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </Field>
                    </Panel>

                    <Panel>
                        <PanelHeader icon={Calculator} title="Préstamo" />
                        <div className="grid gap-3 p-4">
                            <div>
                                <p className="text-muted-foreground text-sm">Monto a entregar</p>
                                <p className="num text-2xl font-bold">{money(principal)}</p>
                                <InputError message={(errors as Record<string, string>).principal} />
                            </div>
                            <dl className="grid gap-1.5 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">
                                        Interés mensual ({rate.toLocaleString('es-BO', { maximumFractionDigits: 2 })}%)
                                    </dt>
                                    <dd className="num">{money(monthlyInterest)}</dd>
                                </div>
                                {data.items.length > 1 && (
                                    <ul className="text-muted-foreground -mt-1 grid gap-0.5 border-l-2 pl-2 text-xs">
                                        {data.items.map((item, i) => (
                                            <li key={i} className="flex justify-between gap-2">
                                                <span className="truncate">
                                                    {item.description || categoryOf(item)?.name} · {toNumber(categoryOf(item)?.monthly_interest_rate)}
                                                    %
                                                </span>
                                                <span className="num shrink-0">
                                                    {money(Math.round(loanCents[i] * toNumber(categoryOf(item)?.monthly_interest_rate)) / 10000)}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">Interés por todo el plazo</dt>
                                    <dd className="num">{money(totalInterest)}</dd>
                                </div>
                                <div className="flex items-baseline justify-between border-t pt-2">
                                    <dt className="font-semibold">Total a devolver</dt>
                                    <dd className="num text-lg font-bold">{money(sumMoney([principal, totalInterest]))}</dd>
                                </div>
                            </dl>
                            {cashRegister && cashBalance !== null && (
                                <p className={cn('text-xs', notEnoughCash ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                                    {notEnoughCash
                                        ? `Saldo insuficiente en caja ${cashRegister.number}: hay ${money(cashBalance)} y se necesitan ${money(principal)}.`
                                        : `Sale de caja ${cashRegister.number} · saldo ${money(cashBalance)}`}
                                </p>
                            )}
                            {otherErrors.map((message) => (
                                <InputError key={message} message={message} />
                            ))}
                            <Button
                                type="submit"
                                size="lg"
                                className="btn-brand w-full"
                                disabled={processing || !customer || !cashRegister || principal < 1 || invalidLoan || notEnoughCash}
                            >
                                {processing && <LoaderCircle className="animate-spin" />}
                                Registrar y entregar {money(principal)}
                            </Button>
                        </div>
                    </Panel>
                </div>
            </form>
        </AdminLayout>
    );
}
