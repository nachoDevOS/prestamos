import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { Field, RequiredMark } from '@/components/admin/common/field';
import { PageHeader } from '@/components/admin/common/page-header';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { type CompanySettings } from '@/types/admin/lending';
import { Head, router, useForm } from '@inertiajs/react';
import { Building2, CalendarOff, Coins, LoaderCircle, MapPin, Plus, Save, Settings2, Trash2, X } from 'lucide-react';
import { FormEventHandler, useState } from 'react';

/*
 * PÁGINA: Configuración del negocio  (ruta /admin/configuration, permiso configuracion.ver)
 * Props: SettingController@edit. Datos de la empresa para recibos, distancia GPS, feriados y precio del oro y la plata.
 */

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Configuración', href: '/admin/configuration' }];

interface Props {
    settings: CompanySettings;
    holidays: { id: number; date: string; name: string }[];
}

/** Precios del servidor (número o null) → textos para los campos; null = vacío. */
const priceInputs = (prices: Record<string, string | number | null> | undefined): Record<string, string> =>
    Object.fromEntries(Object.entries(prices ?? {}).map(([grade, price]) => [grade, price === null ? '' : String(price)]));

export default function Configuration({ settings, holidays }: Props) {
    const can = useCan();
    const canEdit = can('configuracion.editar');
    const canAddHoliday = can('catalogos.crear');
    const canRemoveHoliday = can('catalogos.eliminar');
    const [removing, setRemoving] = useState<{ id: number; name: string } | null>(null);

    const { data, setData, put, processing, errors, isDirty, setDefaults } = useForm({
        company_name: settings.company_name ?? '',
        company_phone: settings.company_phone ?? '',
        company_address: settings.company_address ?? '',
        receipt_footer: settings.receipt_footer ?? '',
        geofence_meters: String(settings.geofence_meters ?? 300),
        gold_prices: priceInputs(settings.gold_prices),
        silver_prices: priceInputs(settings.silver_prices),
    });

    const holiday = useForm({ date: '', name: '' });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        // setDefaults: lo guardado pasa a ser el punto de partida (vuelve a "sin cambios")
        put(route('admin.configuration.update'), { preserveScroll: true, onSuccess: () => setDefaults() });
    };

    const addHoliday: FormEventHandler = (e) => {
        e.preventDefault();
        holiday.post(route('admin.holidays.store'), { preserveScroll: true, onSuccess: () => holiday.reset() });
    };

    const errorList = errors as Record<string, string>;

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Configuración" />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Settings2}
                    title="Configuración"
                    description="Datos del negocio, cobranza, feriados y precio de los metales."
                    actions={
                        canEdit && (
                            <>
                                {isDirty && <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Cambios sin guardar</span>}
                                <Button type="submit" form="settings-form" className="btn-brand" disabled={processing || !isDirty}>
                                    {processing ? <LoaderCircle className="animate-spin" /> : <Save />}
                                    Guardar cambios
                                </Button>
                            </>
                        )
                    }
                />

                {/* Un solo formulario para empresa, GPS y metales: el botón Guardar de arriba lo envía (form="settings-form") */}
                <form id="settings-form" onSubmit={submit} className="hidden" />

                <div className="grid items-start gap-4 xl:grid-cols-2">
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel>
                            <PanelHeader icon={Building2} title="Empresa" description="Aparece en los recibos." />
                            <div className="grid gap-3 p-4 sm:grid-cols-2">
                                <Field label="Nombre" required htmlFor="company_name" error={errors.company_name}>
                                    <Input
                                        id="company_name"
                                        form="settings-form"
                                        value={data.company_name}
                                        onChange={(e) => setData('company_name', e.target.value)}
                                        disabled={!canEdit}
                                    />
                                </Field>
                                <Field label="Teléfono" htmlFor="company_phone" error={errors.company_phone}>
                                    <Input
                                        id="company_phone"
                                        form="settings-form"
                                        value={data.company_phone}
                                        onChange={(e) => setData('company_phone', e.target.value)}
                                        placeholder="Ej: 71234567"
                                        disabled={!canEdit}
                                    />
                                </Field>
                                <Field label="Dirección" htmlFor="company_address" error={errors.company_address}>
                                    <Input
                                        id="company_address"
                                        form="settings-form"
                                        value={data.company_address}
                                        onChange={(e) => setData('company_address', e.target.value)}
                                        placeholder="Ej: Av. 6 de Agosto #123"
                                        disabled={!canEdit}
                                    />
                                </Field>
                                <Field label="Pie del recibo" htmlFor="receipt_footer" error={errors.receipt_footer}>
                                    <Input
                                        id="receipt_footer"
                                        form="settings-form"
                                        value={data.receipt_footer}
                                        onChange={(e) => setData('receipt_footer', e.target.value)}
                                        disabled={!canEdit}
                                    />
                                </Field>
                            </div>
                        </Panel>

                        <Panel>
                            <PanelHeader icon={MapPin} title="Cobranza" />
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                                <div className="grid gap-0.5">
                                    <label htmlFor="geofence_meters" className="text-sm font-medium">
                                        Distancia de control GPS <RequiredMark />
                                    </label>
                                    <p className="text-muted-foreground text-xs">Cobros o visitas más lejos del cliente se marcan en rojo.</p>
                                </div>
                                <div className="relative ml-auto w-32">
                                    <Input
                                        id="geofence_meters"
                                        form="settings-form"
                                        type="number"
                                        min={20}
                                        max={5000}
                                        value={data.geofence_meters}
                                        onChange={(e) => setData('geofence_meters', e.target.value)}
                                        className="num pr-14"
                                        disabled={!canEdit}
                                    />
                                    <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
                                        metros
                                    </span>
                                </div>
                                <InputError message={errors.geofence_meters} className="w-full" />
                            </div>
                        </Panel>

                        <Panel>
                            <PanelHeader icon={CalendarOff} title="Feriados" description="Los cronogramas nuevos no ponen cuotas en estas fechas." />
                            {canAddHoliday && (
                                <form onSubmit={addHoliday} className="grid gap-2 border-b p-4 sm:grid-cols-[150px_1fr_auto]">
                                    <Input
                                        type="date"
                                        value={holiday.data.date}
                                        onChange={(e) => holiday.setData('date', e.target.value)}
                                        aria-label="Fecha del feriado"
                                    />
                                    <Input
                                        value={holiday.data.name}
                                        onChange={(e) => holiday.setData('name', e.target.value)}
                                        placeholder="Nombre del feriado, ej: Carnaval"
                                        aria-label="Nombre del feriado"
                                    />
                                    <Button type="submit" variant="outline" disabled={holiday.processing}>
                                        <Plus /> Agregar
                                    </Button>
                                    <InputError message={holiday.errors.date ?? holiday.errors.name} className="sm:col-span-3" />
                                </form>
                            )}
                            <div className="max-h-80 divide-y overflow-y-auto">
                                {holidays.map((h) => (
                                    <div key={h.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                                        <span className="num text-muted-foreground w-32 shrink-0 text-xs">
                                            {formatDay(h.date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate">{h.name}</span>
                                        {canRemoveHoliday && (
                                            <button
                                                type="button"
                                                onClick={() => setRemoving(h)}
                                                className="text-muted-foreground rounded-md p-1 hover:text-rose-600"
                                                aria-label={`Quitar ${h.name}`}
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                                {holidays.length === 0 && (
                                    <p className="text-muted-foreground p-6 text-center text-sm">No hay feriados registrados.</p>
                                )}
                            </div>
                        </Panel>
                    </div>

                    <Panel className="min-w-0">
                        <PanelHeader
                            icon={Coins}
                            title="Precio de metales"
                            description="Bs por gramo para tasar joyas. Vacío (—) = sin precio, no se calcula."
                        />
                        <MetalPrices
                            title="Oro"
                            subtitle="por quilataje"
                            accent="bg-amber-400"
                            prices={data.gold_prices}
                            gradeLabel={(karat) => `${karat} K`}
                            gradeName="quilataje"
                            example="9"
                            range={{ min: 1, max: 24 }}
                            error={errorList.gold_prices}
                            errorFor={(karat) => errorList[`gold_prices.${karat}`]}
                            onChange={(prices) => setData('gold_prices', prices)}
                            disabled={!canEdit}
                        />
                        <MetalPrices
                            title="Plata"
                            subtitle="por ley · 925 = plata esterlina"
                            accent="bg-slate-400"
                            prices={data.silver_prices}
                            gradeLabel={(purity) => `Ley ${purity}`}
                            gradeName="ley"
                            example="800"
                            range={{ min: 100, max: 999 }}
                            error={errorList.silver_prices}
                            errorFor={(purity) => errorList[`silver_prices.${purity}`]}
                            onChange={(prices) => setData('silver_prices', prices)}
                            disabled={!canEdit}
                        />
                    </Panel>
                </div>
            </div>

            <ConfirmDialog
                open={removing !== null}
                onClose={() => setRemoving(null)}
                title={`¿Quitar el feriado ${removing?.name}?`}
                confirmLabel="Quitar"
                destructive
                onConfirm={(done) =>
                    removing && router.delete(route('admin.holidays.destroy', removing.id), { preserveScroll: true, onFinish: done })
                }
            />
        </AdminLayout>
    );
}

/** Precios de un metal (oro por quilataje, plata por ley): una línea por grado, con agregar y quitar. */
function MetalPrices({
    title,
    subtitle,
    accent,
    prices,
    gradeLabel,
    gradeName,
    example,
    range,
    error,
    errorFor,
    onChange,
    disabled,
}: {
    title: string;
    subtitle: string;
    /** Color del punto junto al título */
    accent: string;
    prices: Record<string, string>;
    gradeLabel: (grade: string) => string;
    /** "quilataje" o "ley", para los textos */
    gradeName: string;
    /** Ejemplo para el campo de agregar */
    example: string;
    range: { min: number; max: number };
    error?: string;
    errorFor: (grade: string) => string | undefined;
    onChange: (prices: Record<string, string>) => void;
    disabled: boolean;
}) {
    const [newGrade, setNewGrade] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const grades = Object.keys(prices);

    const add = () => {
        const grade = Number(newGrade);
        if (!Number.isInteger(grade) || grade < range.min || grade > range.max) {
            setProblem(`Escribe un ${gradeName} entre ${range.min} y ${range.max}.`);
            return;
        }
        if (String(grade) in prices) {
            setProblem(`${gradeLabel(String(grade))} ya está en la lista.`);
            return;
        }
        onChange({ ...prices, [String(grade)]: '' });
        setNewGrade('');
        setProblem(null);
    };

    const remove = (grade: string) => onChange(Object.fromEntries(Object.entries(prices).filter(([key]) => key !== grade)));

    return (
        <section className="border-b p-4 last:border-b-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`size-2.5 rounded-full ${accent}`} />
                    {title}
                    <span className="text-muted-foreground text-xs font-normal">{subtitle}</span>
                </h3>
                {!disabled && (
                    <div className="flex gap-1.5">
                        <Input
                            type="number"
                            min={range.min}
                            max={range.max}
                            value={newGrade}
                            onChange={(e) => {
                                setNewGrade(e.target.value);
                                setProblem(null);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    add();
                                }
                            }}
                            placeholder={`Ej: ${example}`}
                            aria-label={`Nuevo ${gradeName} (${range.min} a ${range.max})`}
                            className="num h-8 w-24"
                        />
                        <Button type="button" variant="outline" size="sm" onClick={add}>
                            <Plus /> Agregar
                        </Button>
                    </div>
                )}
            </div>
            <InputError message={problem ?? error} className="mb-2" />

            {grades.length === 0 ? (
                <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-sm">
                    Ningún {gradeName} cargado: no se podrá tasar {title.toLowerCase()}.
                </p>
            ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                    {grades.map((grade) => (
                        <div key={grade} className="grid gap-1">
                            <div className="flex items-center gap-2">
                                <label htmlFor={`${title}-${grade}`} className="w-14 shrink-0 text-sm font-semibold">
                                    {gradeLabel(grade)}
                                </label>
                                <div className="relative min-w-0 flex-1">
                                    <Input
                                        id={`${title}-${grade}`}
                                        form="settings-form"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={prices[grade]}
                                        onChange={(e) => onChange({ ...prices, [grade]: e.target.value })}
                                        placeholder="—"
                                        className="num pr-12"
                                        disabled={disabled}
                                    />
                                    <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs">
                                        Bs/g
                                    </span>
                                </div>
                                {!disabled && (
                                    <button
                                        type="button"
                                        onClick={() => remove(grade)}
                                        className="text-muted-foreground hover:text-destructive shrink-0 rounded-md p-1"
                                        aria-label={`Quitar ${gradeLabel(grade)}`}
                                    >
                                        <X className="size-4" />
                                    </button>
                                )}
                            </div>
                            <InputError message={errorFor(grade)} />
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
