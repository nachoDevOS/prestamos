import { ErrorsAlert } from '@/components/admin/common/errors-alert';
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
import { type BreadcrumbItem } from '@/types';
import { type PawnCategoryOption } from '@/types/admin/lending';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Calculator, Gem, LoaderCircle, Package, UserRound } from 'lucide-react';
import { FormEventHandler, useState } from 'react';

interface Props {
    today: string;
    categories: PawnCategoryOption[];
    goldPrices: Record<string, string | number | null>;
    silverPrices: Record<string, string | number | null>;
    draft: {
        code: string;
        draft_version: number;
        customer: PickedCustomer;
        items: PawnItemForm[];
        disbursed_at: string | null;
        term_months: number;
        storage_location: string | null;
        notes: string | null;
    } | null;
}

export default function PawnCreate({ today, categories, goldPrices, silverPrices, draft }: Props) {
    const [customer, setCustomer] = useState<PickedCustomer | null>(draft?.customer ?? null);
    const title = draft ? 'Editar empeño pendiente' : 'Nuevo empeño';
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Empeños', href: route('admin.pawns.index') },
        { title, href: draft ? route('admin.pawns.edit', draft.code) : route('admin.pawns.create') },
    ];

    const { data, setData, post, transform, processing, errors, clearErrors } = useForm<{
        customer: string;
        disbursed_at: string;
        term_months: string;
        storage_location: string;
        notes: string;
        items: PawnItemForm[];
    }>({
        customer: draft?.customer.code ?? '',
        disbursed_at: draft?.disbursed_at ?? today,
        term_months: String(draft?.term_months ?? 1),
        storage_location: draft?.storage_location ?? '',
        notes: draft?.notes ?? '',
        items:
            draft?.items.map((item) => ({
                ...item,
                photo: null,
                features: {
                    ...Object.fromEntries((categories.find((c) => String(c.id) === item.pawn_category_id)?.features ?? []).map((name) => [name, ''])),
                    ...item.features,
                },
            })) ?? [],
    });

    const categoryOf = (item: PawnItemForm) => categories.find((c) => String(c.id) === item.pawn_category_id);
    const futureDate = data.disbursed_at > today;

    const updateItem = (index: number, changes: Partial<PawnItemForm>) =>
        setData(
            'items',
            data.items.map((item, i) => (i === index ? { ...item, ...changes } : item)),
        );

    const totals = data.items.map((item) => pawnItemTotals(item, categoryOf(item)));
    const appraised = sumMoney(totals.map((t) => t.appraised));
    const recommended = sumMoney(totals.map((t) => t.recommended));
    // Monto propuesto: la suma de lo que se presta por cada prenda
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

    // Errores del servidor que no tienen un campo en pantalla: se muestran junto al botón
    const SHOWN_ERRORS = ['customer', 'disbursed_at', 'term_months', 'storage_location', 'notes', 'items', 'principal'];
    const ITEM_ERRORS = /^items\.\d+\.(description|pawn_category_id|weight_grams|karat|silver_purity|photo|appraised_value|quantity|loan_amount)$/;
    const otherErrors = Object.entries(errors as Record<string, string>)
        .filter(([key]) => !SHOWN_ERRORS.includes(key) && !ITEM_ERRORS.test(key))
        .map(([, message]) => message);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        transform((form) => ({
            ...form,
            ...(draft ? { _method: 'put', draft_version: draft.draft_version } : {}),
            principal: principal.toFixed(2),
            items: form.items.map((item) => ({ ...pawnItemPayload(item), existing_photo: undefined })),
        }));
        post(draft ? route('admin.pawns.update', draft.code) : route('admin.pawns.store'), { forceFormData: true });
    };

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={title} />
            <form onSubmit={submit} className="pawn-screen flex w-full min-w-0 flex-1 flex-col gap-3 p-3 md:gap-4 md:p-4">
                <PageHeader
                    icon={Gem}
                    title={
                        <span className="flex items-center gap-1">
                            <Link
                                href={route('admin.pawns.index')}
                                aria-label="Volver a empeños"
                                className="-my-2 -ml-2 grid size-11 shrink-0 place-items-center rounded-md md:hidden"
                            >
                                <ArrowLeft className="size-5" />
                            </Link>
                            {title}
                        </span>
                    }
                    description="Los intereses se calculan desde la fecha elegida. El contrato y la salida de caja se generan al aprobar."
                />

                <ErrorsAlert />

                <Panel>
                    <PanelHeader icon={UserRound} title="Datos generales" />
                    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 p-4 md:grid-cols-[12rem_7rem_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_12rem_7rem_16rem]">
                        <Field label="Cliente" required htmlFor="customer" error={errors.customer} className="col-span-2 md:col-span-3 xl:col-span-1">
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
                            label="Fecha del empeño"
                            required
                            htmlFor="disbursed_at"
                            error={futureDate ? 'La fecha del empeño no puede ser futura.' : errors.disbursed_at}
                            className="col-span-2 min-w-0 md:col-span-1"
                        >
                            <Input
                                id="disbursed_at"
                                type="date"
                                required
                                min="1000-01-01"
                                max={today}
                                value={data.disbursed_at}
                                onChange={(e) => {
                                    clearErrors('disbursed_at');
                                    setData('disbursed_at', e.target.value);
                                }}
                            />
                        </Field>
                        <Field label="Plazo (meses)" required htmlFor="term_months" error={errors.term_months}>
                            <Input
                                id="term_months"
                                inputMode="numeric"
                                type="number"
                                min={1}
                                max={24}
                                value={data.term_months}
                                onChange={(e) => setData('term_months', e.target.value)}
                                className="num"
                            />
                        </Field>
                        <Field
                            label={
                                <>
                                    <span className="md:hidden">Bóveda</span>
                                    <span className="hidden md:inline">Ubicación en bóveda</span>
                                </>
                            }
                            htmlFor="storage_location"
                            error={errors.storage_location}
                        >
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
                                    key={item.id ?? 'new-' + index}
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
                    {data.items.length > 0 && (
                        <div className="px-4 pt-3 md:hidden">
                            <SimpleSelect
                                options={categories}
                                value=""
                                onChange={addItem}
                                placeholder="+ Agregar otra prenda"
                                className="text-primary"
                            />
                        </div>
                    )}
                    <div className="flex flex-wrap justify-end gap-x-8 gap-y-1 px-4 py-2.5 text-sm max-md:grid max-md:grid-cols-1 max-md:[&>p]:flex max-md:[&>p]:justify-between max-md:[&>p]:gap-3">
                        <p>
                            <span className="text-muted-foreground">
                                Avalúo total<span className="hidden md:inline"> (máximo a prestar)</span>
                            </span>{' '}
                            <span className="num font-semibold">{money(appraised)}</span>
                        </p>
                        <p>
                            <span className="text-muted-foreground">Recomendado</span>{' '}
                            <span className="num font-semibold text-emerald-700 dark:text-emerald-400">{money(recommended)}</span>
                        </p>
                    </div>
                </Panel>

                <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <Panel className="p-4">
                        <Field label="Observaciones (opcional)" htmlFor="notes" error={errors.notes}>
                            <Textarea id="notes" rows={3} value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </Field>
                    </Panel>

                    <Panel>
                        <PanelHeader icon={Calculator} title="Préstamo" />
                        <div className="grid gap-3 p-4">
                            <div>
                                <p className="text-muted-foreground text-sm">Monto propuesto</p>
                                <p className="num text-2xl font-bold">{money(principal)}</p>
                                <InputError message={(errors as Record<string, string>).principal} />
                            </div>
                            <dl className="grid gap-1.5 text-sm max-md:[&>div]:flex-wrap max-md:[&>div]:gap-x-1">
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
                                    <dt className="font-semibold">Total al vencimiento inicial</dt>
                                    <dd className="num text-lg font-bold">{money(sumMoney([principal, totalInterest]))}</dd>
                                </div>
                            </dl>
                            {otherErrors.map((message) => (
                                <InputError key={message} message={message} />
                            ))}
                            <Button
                                type="submit"
                                className="btn-brand w-full"
                                disabled={processing || !customer || !data.disbursed_at || futureDate || principal < 1 || invalidLoan}
                            >
                                {processing && <LoaderCircle className="animate-spin" />}
                                {draft ? 'Guardar cambios' : 'Guardar como pendiente'}
                            </Button>
                        </div>
                    </Panel>
                </div>
            </form>
        </AdminLayout>
    );
}
