/**
 * FILA DE PRENDA en la tabla de "Nuevo empeño": tipo y descripción, características, foto, avalúo, cantidad y monto a prestar.
 * Avalúo y peso se escriben POR UNIDAD; al guardar se envía el total de la fila (pawnItemPayload).
 * En pantalla ancha es una fila de tabla; en celular los mismos datos se apilan con su etiqueta.
 *
 * Las columnas dependen del ancho del contenedor: la tabla debe ir dentro de un elemento con la clase @container.
 */
import { RequiredMark } from '@/components/admin/common/field';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { KindIcon } from '@/components/admin/lending/kind-icon';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUploadLimits } from '@/hooks/use-upload-limits';
import { money, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type PawnCategoryOption } from '@/types/admin/lending';
import { Camera, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

/** appraised_value y weight_grams son por unidad. loan_amount es solo de pantalla: se envía la suma como monto del empeño. */
export type PawnItemForm = {
    id?: number;
    existing_photo?: string | null;
    remove_photo?: boolean;
    pawn_category_id: string;
    description: string;
    quantity: string;
    weight_grams: string;
    karat: string;
    /** Ley de la plata (900, 925, 950) */
    silver_purity: string;
    features: Record<string, string>;
    appraised_value: string;
    loan_amount: string;
    photo: File | null;
};

/** Prenda nueva de una categoría, con sus características listas para llenar. karat/silver_purity: los que vienen elegidos. */
export const newPawnItem = (category: PawnCategoryOption, metal: { karat: string; silver_purity: string }): PawnItemForm => ({
    pawn_category_id: String(category.id),
    description: '',
    quantity: '1',
    weight_grams: '',
    karat: metal.karat,
    silver_purity: metal.silver_purity,
    features: Object.fromEntries((category.features ?? []).map((feature) => [feature, ''])),
    appraised_value: '',
    loan_amount: '',
    photo: null,
});

const quantityOf = (item: PawnItemForm) => Math.max(1, Math.trunc(toNumber(item.quantity)));

/** Avalúo total de la fila y lo recomendado a prestar (% de la categoría). El máximo que se puede prestar es el avalúo. */
export const pawnItemTotals = (item: PawnItemForm, category?: PawnCategoryOption) => {
    const cents = Math.round(toNumber(item.appraised_value) * 100) * quantityOf(item);

    return { appraised: cents / 100, recommended: Math.floor((cents * toNumber(category?.loan_to_value)) / 100) / 100 };
};

/** Datos de la fila como los espera el servidor: avalúo y peso totales (unidad × cantidad). */
export const pawnItemPayload = (item: PawnItemForm): PawnItemForm => ({
    ...item,
    appraised_value: item.appraised_value && pawnItemTotals(item).appraised.toFixed(2),
    weight_grams: item.weight_grams && (toNumber(item.weight_grams) * quantityOf(item)).toFixed(2),
});

const COLUMNS = '@4xl:grid-cols-[1.5rem_minmax(10rem,1fr)_minmax(12rem,1.8fr)_4.5rem_7rem_4rem_7.5rem_2rem] @4xl:gap-3';

/** "Custodia (física o solo documentos)" → etiqueta corta "Custodia" y lo del paréntesis como ejemplo dentro del campo. */
const splitFeature = (feature: string) => {
    const match = feature.match(/^(.+?)\s*\((.+)\)$/);

    return match ? { label: match[1], placeholder: match[2] } : { label: feature, placeholder: undefined };
};

/** Títulos de la tabla (solo en pantalla ancha). */
export function PawnItemsHeader() {
    return (
        <div className={cn('bg-muted/60 text-muted-foreground hidden gap-4 border-y px-4 py-2 text-xs font-medium @4xl:grid', COLUMNS)}>
            <span>N°</span>
            <span>
                Prenda <RequiredMark />
            </span>
            <span>Características</span>
            <span>Foto</span>
            <span>
                Avalúo c/u (Bs) <RequiredMark />
            </span>
            <span>Cantidad</span>
            <span>
                A prestar (Bs) <RequiredMark />
            </span>
            <span />
        </div>
    );
}

interface PawnItemRowProps {
    number: number;
    item: PawnItemForm;
    category?: PawnCategoryOption;
    /** Precio por gramo de cada quilataje que se recibe (Configuración); null = sin precio */
    goldPrices: Record<string, string | number | null>;
    /** Precio por gramo de cada ley de plata (Configuración); null = sin precio */
    silverPrices: Record<string, string | number | null>;
    onChange: (changes: Partial<PawnItemForm>) => void;
    onRemove: () => void;
    errorFor: (field: string) => string | undefined;
}

export function PawnItemRow({ number, item, category, goldPrices, silverPrices, onChange, onRemove, errorFor }: PawnItemRowProps) {
    const imageUrl = useStorageUrl();
    const isGold = category?.kind === 'jewelry';
    const isSilver = category?.kind === 'silver';
    // Valor del metal por unidad: peso × precio del gramo según quilataje (oro) o ley (plata)
    const metalValueOf = (next: PawnItemForm) =>
        Math.round(toNumber(next.weight_grams) * toNumber(isGold ? goldPrices[next.karat] : isSilver ? silverPrices[next.silver_purity] : 0) * 100) /
        100;
    const metalValue = metalValueOf(item);

    const { appraised, recommended } = pawnItemTotals(item, category);
    const loan = toNumber(item.loan_amount);
    const loanProblem =
        item.loan_amount !== '' && loan <= 0
            ? 'Debe ser mayor a 0.'
            : loan > appraised && appraised > 0
              ? `No puede pasar del avalúo (${money(appraised)}).`
              : null;

    /** Al cambiar el avalúo o la cantidad se vuelve a sugerir el monto a prestar (el recomendado por la categoría). */
    const changeValue = (changes: Partial<PawnItemForm>) => {
        const suggested = pawnItemTotals({ ...item, ...changes }, category).recommended;
        onChange({ ...changes, loan_amount: suggested > 0 ? suggested.toFixed(2) : '' });
    };

    /** Al cambiar peso, quilataje o ley, el avalúo pasa a ser el valor del metal (y se vuelve a sugerir el monto a prestar). */
    const changeMetal = (changes: Partial<PawnItemForm>) => {
        const value = metalValueOf({ ...item, ...changes });
        if (value > 0) {
            changeValue({ ...changes, appraised_value: value.toFixed(2) });
        } else {
            onChange(changes);
        }
    };

    const removeFeature = (feature: string) =>
        onChange({ features: Object.fromEntries(Object.entries(item.features).filter(([key]) => key !== feature)) });

    return (
        <div
            className={cn(
                'relative grid items-start gap-4 border-b p-4 @max-4xl:grid-cols-[minmax(0,1fr)_6rem] @max-4xl:[&>div]:col-span-2',
                COLUMNS,
            )}
        >
            <span className="text-muted-foreground num hidden pt-1.5 text-sm @4xl:block">{number}</span>

            <div className="grid min-w-0 gap-2">
                <div className="flex items-center gap-2 pr-10 @4xl:pr-0">
                    {category && <KindIcon kind={category.kind} />}
                    <div className="min-w-0">
                        <p className="wrap-anywhere text-sm font-semibold">
                            <span className="@4xl:hidden">{number}. </span>
                            {category?.name}
                        </p>
                        <p className="text-muted-foreground text-xs">
                            {toNumber(category?.monthly_interest_rate)}% mensual · recomendado {toNumber(category?.loan_to_value)}%
                        </p>
                    </div>
                </div>
                <div className="grid gap-1">
                    <span className="text-muted-foreground text-xs">
                        Descripción <RequiredMark />
                    </span>
                    <Input
                        value={item.description}
                        onChange={(e) => onChange({ description: e.target.value })}
                        placeholder={category ? `Descripción de ${category.name.toLowerCase()}` : 'Descripción de la joya o artículo'}
                        aria-label="Descripción"
                        aria-invalid={Boolean(errorFor('description'))}
                    />
                </div>
                <InputError message={errorFor('description') ?? errorFor('pawn_category_id')} />
            </div>

            <Cell label="Características" error={errorFor('weight_grams') ?? errorFor('karat') ?? errorFor('silver_purity')}>
                <div className="@container grid gap-1.5">
                    {(isGold || isSilver) && (
                        <div className="mb-1 grid gap-2 @xs:grid-cols-2">
                            <div className="grid gap-1">
                                <span className="text-muted-foreground text-xs">
                                    Peso c/u <RequiredMark />
                                </span>
                                <div className="relative">
                                    <Input
                                        type="number"
                                        inputMode="decimal"
                                        step="0.01"
                                        min={0}
                                        value={item.weight_grams}
                                        onChange={(e) => changeMetal({ weight_grams: e.target.value })}
                                        placeholder="0"
                                        className="num pr-7"
                                        aria-label="Peso por unidad en gramos"
                                    />
                                    <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
                                        g
                                    </span>
                                </div>
                            </div>
                            <div className="grid gap-1">
                                <span className="text-muted-foreground text-xs">
                                    {isGold ? 'Quilataje' : 'Ley'} <RequiredMark />
                                </span>
                                {isGold ? (
                                    <SimpleSelect
                                        options={Object.keys(goldPrices).map((k) => ({
                                            id: k,
                                            name: `${k} K${goldPrices[k] ? ` · Bs ${goldPrices[k]}/g` : ' · sin precio'}`,
                                        }))}
                                        value={item.karat}
                                        onChange={(v) => changeMetal({ karat: v })}
                                    />
                                ) : (
                                    <SimpleSelect
                                        options={Object.keys(silverPrices).map((k) => ({
                                            id: k,
                                            name: `Ley ${k}${silverPrices[k] ? ` · Bs ${silverPrices[k]}/g` : ' · sin precio'}`,
                                        }))}
                                        value={item.silver_purity}
                                        onChange={(v) => changeMetal({ silver_purity: v })}
                                    />
                                )}
                            </div>
                        </div>
                    )}
                    <div className="grid gap-x-5 gap-y-0.5 @md:grid-cols-2">
                        {Object.entries(item.features).map(([feature, value]) => {
                            const { label, placeholder } = splitFeature(feature);

                            return (
                                <div key={feature} className="flex items-center gap-2 text-sm">
                                    <label className="flex min-w-0 flex-1 items-center gap-2">
                                        <span className="text-muted-foreground max-md:wrap-anywhere w-20 shrink-0 md:truncate" title={feature}>
                                            {label}
                                        </span>
                                        <input
                                            value={value}
                                            maxLength={120}
                                            onChange={(e) => onChange({ features: { ...item.features, [feature]: e.target.value } })}
                                            placeholder={placeholder}
                                            className="border-input focus:border-ring placeholder:text-muted-foreground/70 h-7 w-full min-w-0 border-b bg-transparent outline-hidden placeholder:text-xs"
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => removeFeature(feature)}
                                        className="text-muted-foreground hover:text-destructive shrink-0 rounded p-0.5 max-md:grid max-md:size-11 max-md:place-items-center"
                                        aria-label={`Quitar ${label}`}
                                    >
                                        <X className="size-3.5" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <AddFeature
                        onAdd={(name) => {
                            if (!(name in item.features)) onChange({ features: { ...item.features, [name]: '' } });
                        }}
                    />
                </div>
            </Cell>

            <Cell label="Foto" className="@max-4xl:col-span-1! @max-4xl:row-start-3" error={errorFor('photo')}>
                <PhotoInput
                    photo={item.photo}
                    existing={item.remove_photo ? null : imageUrl(item.existing_photo)}
                    onChange={(photo) => onChange({ photo, remove_photo: false })}
                />
                {(item.photo || (item.existing_photo && !item.remove_photo)) && (
                    <button type="button" className="text-destructive text-xs" onClick={() => onChange({ photo: null, remove_photo: true })}>
                        Quitar foto
                    </button>
                )}
            </Cell>

            <Cell label="Avalúo por unidad (Bs)" required error={errorFor('appraised_value')}>
                <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={0}
                    value={item.appraised_value}
                    onChange={(e) => changeValue({ appraised_value: e.target.value })}
                    placeholder="0,00"
                    className="num font-semibold"
                    aria-label="Avalúo por unidad en bolivianos"
                />
                {quantityOf(item) > 1 && appraised > 0 && <p className="text-muted-foreground text-xs">Total {money(appraised)}</p>}
                {/* Si se cambió el avalúo a mano, enlace para volver al valor del metal */}
                {metalValue > 0 && Math.abs(toNumber(item.appraised_value) - metalValue) >= 0.01 && (
                    <button
                        type="button"
                        className="text-primary text-left text-xs font-medium hover:underline"
                        onClick={() => changeValue({ appraised_value: metalValue.toFixed(2) })}
                    >
                        Usar {isGold ? 'oro' : 'plata'}: {money(metalValue)}
                    </button>
                )}
            </Cell>

            <Cell label="Cantidad" className="@max-4xl:col-span-1! @max-4xl:row-start-3" error={errorFor('quantity')}>
                <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => changeValue({ quantity: e.target.value })}
                    className="num"
                    aria-label="Cantidad"
                />
            </Cell>

            <Cell label="A prestar (Bs)" required error={loanProblem ? undefined : errorFor('loan_amount')}>
                <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={0.01}
                    max={appraised || undefined}
                    value={item.loan_amount}
                    onChange={(e) => onChange({ loan_amount: e.target.value.replace('-', '') })}
                    // Sin negativos ni notación científica
                    onKeyDown={(e) => ['-', '+', 'e', 'E'].includes(e.key) && e.preventDefault()}
                    placeholder="0,00"
                    className="num font-semibold"
                    aria-label="Monto a prestar en bolivianos"
                    aria-invalid={loanProblem !== null}
                />
                {loanProblem ? (
                    <p className="text-destructive text-xs font-medium">{loanProblem}</p>
                ) : (
                    appraised > 0 && (
                        <div className="text-muted-foreground grid text-xs">
                            <button
                                type="button"
                                onClick={() => onChange({ loan_amount: recommended.toFixed(2) })}
                                className={cn(
                                    'max-md:text-primary text-left hover:underline max-md:font-medium',
                                    loan > recommended && 'text-amber-700 dark:text-amber-400',
                                )}
                                title="Usar el monto recomendado"
                            >
                                Recomendado {money(recommended)}
                            </button>
                            <span>Máx. {money(appraised)}</span>
                        </div>
                    )
                )}
            </Cell>

            <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onRemove}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive absolute top-3 right-3 size-8 max-md:size-11 @4xl:static"
                aria-label={`Quitar prenda ${number}`}
            >
                <Trash2 />
            </Button>
        </div>
    );
}

/** Celda: la etiqueta solo se ve en celular (en pantalla ancha está en el título de la tabla). */
function Cell({
    label,
    required,
    error,
    children,
    className,
}: {
    label: string;
    className?: string;
    required?: boolean;
    error?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={cn('grid min-w-0 content-start gap-1.5', className)}>
            <span className="text-sm font-medium @4xl:hidden">
                {label} {required && <RequiredMark />}
            </span>
            {children}
            <InputError message={error} />
        </div>
    );
}

/** "+ agregar": característica extra solo para esta prenda. */
function AddFeature({ onAdd }: { onAdd: (name: string) => void }) {
    const [name, setName] = useState<string | null>(null);

    const confirm = () => {
        // Los corchetes romperían el nombre del campo al enviar el formulario
        const clean = (name ?? '').replace(/[[\]]/g, '').trim();
        if (clean) onAdd(clean);
        setName(null);
    };

    if (name === null) {
        return (
            <button
                type="button"
                onClick={() => setName('')}
                className="text-primary inline-flex items-center gap-1 justify-self-start text-xs font-medium hover:underline"
            >
                <Plus className="size-3.5" /> Agregar característica
            </button>
        );
    }

    return (
        <Input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onBlur={confirm}
            onKeyDown={(e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    confirm();
                }
                if (e.key === 'Escape') setName(null);
            }}
            placeholder="Nombre (ej: Color) y Enter"
            aria-label="Nombre de la característica"
        />
    );
}

/** Cuadro para tomar o elegir la foto, con vista previa. Rechaza fotos más pesadas que UPLOAD_MAX_MB. */
function PhotoInput({ photo, existing, onChange }: { existing: string | null; photo: File | null; onChange: (photo: File | null) => void }) {
    const [preview, setPreview] = useState<string | null>(null);
    const [tooLarge, setTooLarge] = useState<string>();
    const limits = useUploadLimits();

    useEffect(() => {
        if (!photo) {
            setPreview(null);
            return;
        }
        const url = URL.createObjectURL(photo);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [photo]);

    return (
        <div className="grid gap-1">
            <label className="hover:bg-muted text-muted-foreground focus-within:ring-ring/40 flex size-18 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed text-xs focus-within:ring-2 max-md:w-full max-md:flex-row">
                {preview || existing ? (
                    <img src={preview ?? existing ?? undefined} alt="Foto de la prenda" className="size-full object-cover" />
                ) : (
                    <>
                        <Camera className="size-4" />
                        Subir foto
                    </>
                )}
                <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const error = limits.sizeError(file);
                        setTooLarge(error);
                        if (!error) onChange(file);
                    }}
                />
            </label>
            <InputError message={tooLarge} />
        </div>
    );
}
