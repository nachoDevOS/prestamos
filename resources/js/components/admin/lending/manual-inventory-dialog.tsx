import { Field } from '@/components/admin/common/field';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { CustomerPhotoField } from '@/components/admin/customers/customer-photo-field';
import { SalePriceField } from '@/components/admin/lending/sale-price-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { money, sumMoney, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type InventoryRow, type Option } from '@/types/admin/lending';
import { useForm } from '@inertiajs/react';
import { type FormEventHandler } from 'react';

type ManualInventoryForm = {
    name: string;
    pawn_category: string;
    description: string;
    cost: string;
    sale_price: string;
    quantity: string;
    photo: File | null;
    remove_photo: boolean;
};

interface Props {
    item: InventoryRow | null;
    categories: Option[];
    onClose: () => void;
    onSaved: (item: InventoryRow) => void;
}

export function ManualInventoryDialog({ item, categories, onClose, onSaved }: Props) {
    const imageUrl = useStorageUrl();
    const price = toNumber(item?.sale_price);
    const { data, setData, post, errors, processing, transform } = useForm<ManualInventoryForm>({
        name: item?.name ?? '',
        pawn_category: categories.some(({ id }) => id === item?.pawn_category) ? String(item?.pawn_category) : '',
        description: item?.description ?? '',
        cost: item?.cost ?? '',
        sale_price: price > 0 && Number.isInteger(price) ? String(price) : '',
        quantity: '1',
        photo: null,
        remove_photo: false,
    });
    const margin = sumMoney([data.sale_price, -toNumber(data.cost)]);

    const submit: FormEventHandler = (event) => {
        event.preventDefault();
        if (processing) return;
        transform(({ quantity, ...fields }) => (item ? { ...fields, _method: 'put' } : { ...fields, quantity }));
        post(item ? route('admin.inventory.manual.update', item.code) : route('admin.inventory.store'), {
            preserveScroll: true,
            onError: (messages) => {
                if (messages.item) onClose();
            },
            onSuccess: () => {
                if (item) onSaved({ ...item, sale_price: data.sale_price });
                onClose();
            },
        });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && !processing && onClose()}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
                <form onSubmit={submit} className="grid gap-5">
                    <DialogHeader>
                        <DialogTitle>{item ? 'Editar artículo ' + item.number : 'Registrar artículo'}</DialogTitle>
                        <DialogDescription>El costo y el precio son por unidad. Esta operación no mueve caja.</DialogDescription>
                    </DialogHeader>
                    <fieldset disabled={processing} className="grid min-w-0 gap-5 md:grid-cols-[1fr_14rem]">
                        <div className="grid min-w-0 content-start gap-4">
                            <Field label="Nombre" htmlFor="item-name" required error={errors.name}>
                                <Input
                                    id="item-name"
                                    required
                                    maxLength={255}
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    autoFocus
                                />
                            </Field>
                            <Field
                                label="Categoría"
                                htmlFor="item-category"
                                required
                                error={errors.pawn_category}
                                hint={!categories.length ? 'No hay categorías activas. Activá una en Catálogos para continuar.' : undefined}
                            >
                                <SimpleSelect
                                    id="item-category"
                                    options={categories}
                                    value={data.pawn_category}
                                    onChange={(value) => setData('pawn_category', value)}
                                    placeholder="Elegí una categoría"
                                    className="w-full"
                                />
                            </Field>
                            <Field label="Descripción" htmlFor="item-description" error={errors.description}>
                                <Textarea
                                    id="item-description"
                                    rows={2}
                                    maxLength={2000}
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                />
                            </Field>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Costo (Bs)" htmlFor="item-cost" required error={errors.cost}>
                                    <Input
                                        id="item-cost"
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="0.01"
                                        max="999999999999.99"
                                        required
                                        className="num h-10 text-right"
                                        value={data.cost}
                                        onChange={(e) => setData('cost', e.target.value)}
                                    />
                                </Field>
                                <SalePriceField
                                    id="item-price"
                                    label="Precio de venta (Bs)"
                                    value={data.sale_price}
                                    onChange={(value) => setData('sale_price', value)}
                                    error={errors.sale_price}
                                />
                            </div>
                            <p className="bg-muted flex justify-between gap-2 rounded-md px-3 py-2 text-sm" aria-live="polite">
                                Margen por unidad
                                <strong className="num">{data.cost && data.sale_price ? money(margin) : '—'}</strong>
                            </p>
                            {!item && (
                                <Field
                                    label="Cantidad"
                                    htmlFor="item-quantity"
                                    required
                                    error={errors.quantity}
                                    hint="Se crea un artículo por unidad, cada uno con su número."
                                >
                                    <Input
                                        id="item-quantity"
                                        type="number"
                                        inputMode="numeric"
                                        required
                                        min={1}
                                        max={50}
                                        step={1}
                                        value={data.quantity}
                                        onChange={(e) => setData('quantity', e.target.value)}
                                    />
                                </Field>
                            )}
                        </div>
                        <Field label="Foto" className="mx-auto w-full max-w-64">
                            <CustomerPhotoField
                                alt="Foto del artículo"
                                currentUrl={data.remove_photo ? null : imageUrl(item?.photo)}
                                file={data.photo}
                                onChange={(file) => setData('photo', file)}
                                onRemoveCurrent={() => setData('remove_photo', true)}
                                error={errors.photo ?? errors.remove_photo}
                            />
                        </Field>
                    </fieldset>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing || !data.pawn_category}>
                            {processing ? 'Guardando…' : item ? 'Guardar cambios' : 'Registrar artículo'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
