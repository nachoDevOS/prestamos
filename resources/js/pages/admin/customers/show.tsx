import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, Detail, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { Field } from '@/components/admin/common/field';
import { LocationPicker } from '@/components/admin/common/location-picker';
import { PageHeader } from '@/components/admin/common/page-header';
import { PointsMap, directionsUrl } from '@/components/admin/common/points-map';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ToneBadge, type BadgeTone } from '@/components/admin/common/tone-badge';
import { CustomerAvatar } from '@/components/admin/customers/customer-avatar';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { PLACE_STYLES, placeMarkers } from '@/components/admin/lending/map-helpers';
import { ProgressBar } from '@/components/admin/lending/progress-bar';
import { RouteTag } from '@/components/admin/lending/route-tag';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay, formatPublicCode } from '@/lib/format';
import { money, moneyShort, toNumber } from '@/lib/money';
import { useStorageUrl } from '@/lib/storage';
import { type BreadcrumbItem } from '@/types';
import { type Customer } from '@/types/admin/customers';
import { type MapPoint, type Option } from '@/types/admin/lending';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Camera, Contact, Gem, HandCoins, LoaderCircle, MapPin, Navigation, Pencil, Plus, Star, Trash2, Wallet } from 'lucide-react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

/*
 * PÁGINA: Ficha del cliente  (ruta /admin/customers/{code}, permiso clientes.ver)
 * Props: CustomerController@show. Historial de préstamos y empeños, puntualidad y lugares en el mapa (domicilio, negocio…).
 */

interface Address {
    id: number;
    type: string;
    type_label: string;
    address: string;
    reference: string | null;
    visit_hours: string | null;
    latitude: string | null;
    longitude: string | null;
    photo: string | null;
}

interface CustomerLoan {
    code: string;
    number: string;
    product: string | null;
    route: { name: string; color: string } | null;
    principal: string;
    total_amount: string;
    paid_amount: string;
    status: string;
    status_label: string;
    status_tone: BadgeTone;
    created_at: string;
}

interface CustomerPawn {
    code: string;
    number: string;
    items: string;
    principal: string;
    principal_balance: string;
    due_date: string;
    status_label: string;
    status_tone: BadgeTone;
}

interface Props {
    customer: Customer;
    addresses: Address[];
    mapPoints: MapPoint[];
    loans: CustomerLoan[];
    pawns: CustomerPawn[];
    stats: { loans: number; active_loans: number; borrowed: string; punctuality: number | null; paid_installments: number };
    addressTypes: Option[];
    googleMapsKey: string | null;
}

export default function CustomerShow({ customer, addresses, mapPoints, loans, pawns, stats, addressTypes, googleMapsKey }: Props) {
    const can = useCan();
    const imageUrl = useStorageUrl();
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Address | null>(null);
    const [deleting, setDeleting] = useState<Address | null>(null);
    const markers = useMemo(() => placeMarkers(mapPoints), [mapPoints]);

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Clientes', href: '/admin/customers' },
        { title: customer.full_name, href: route('admin.customers.show', customer.code) },
    ];

    const punctualityTone = stats.punctuality === null ? 'slate' : stats.punctuality >= 90 ? 'green' : stats.punctuality >= 70 ? 'amber' : 'red';

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={customer.full_name} />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={Contact}
                    title={
                        <span className="flex items-center gap-3">
                            <CustomerAvatar
                                name={customer.full_name}
                                src={imageUrl(customer.photo_thumb)}
                                fullSrc={imageUrl(customer.photo)}
                                className="size-12"
                            />
                            {customer.full_name}
                        </span>
                    }
                    description={
                        <>
                            CI {customer.document} · {customer.full_phone ?? 'sin teléfono'} ·{' '}
                            <span className="font-mono text-xs">{formatPublicCode(customer.code)}</span>
                        </>
                    }
                    actions={
                        <>
                            {can('empenos.crear') && (
                                <Button variant="outline" asChild>
                                    <Link href={route('admin.pawns.create')}>
                                        <Gem /> Empeño
                                    </Link>
                                </Button>
                            )}
                            {can('prestamos.crear') && (
                                <Button className="btn-brand" asChild>
                                    <Link href={route('admin.loans.create')}>
                                        <HandCoins /> Nuevo préstamo
                                    </Link>
                                </Button>
                            )}
                        </>
                    }
                />

                <StatGrid>
                    <StatCard icon={HandCoins} label="Préstamos" value={stats.loans} hint={`${stats.active_loans} vigente(s)`} />
                    <StatCard icon={Wallet} label="Total prestado" value={moneyShort(stats.borrowed)} tone="violet" />
                    <StatCard
                        icon={Star}
                        label="Puntualidad"
                        value={stats.punctuality === null ? '—' : `${stats.punctuality}%`}
                        hint={`${stats.paid_installments} cuotas pagadas`}
                        tone={punctualityTone}
                        colorValue
                    />
                    <StatCard icon={Gem} label="Empeños" value={pawns.length} tone="amber" />
                </StatGrid>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel className="overflow-hidden">
                            <PanelHeader title="Préstamos" />
                            <DataTable
                                head={
                                    <>
                                        <Th>Préstamo</Th>
                                        <Th className="hidden md:table-cell">Ruta</Th>
                                        <Th align="right">Monto</Th>
                                        <Th className="hidden md:table-cell">Avance</Th>
                                        <Th>Estado</Th>
                                    </>
                                }
                            >
                                {loans.map((loan) => (
                                    <tr key={loan.code}>
                                        <Td>
                                            <Link
                                                href={route('admin.loans.show', loan.code)}
                                                className="text-primary font-mono font-semibold hover:underline"
                                            >
                                                {loan.number}
                                            </Link>
                                            <p className="text-muted-foreground text-xs">
                                                {loan.product} · {formatDay(loan.created_at)}
                                            </p>
                                        </Td>
                                        <Td className="hidden md:table-cell">
                                            {loan.route ? <RouteTag name={loan.route.name} color={loan.route.color} /> : '—'}
                                        </Td>
                                        <Td align="right">{money(loan.principal)}</Td>
                                        <Td className="hidden w-36 md:table-cell">
                                            <ProgressBar
                                                value={
                                                    toNumber(loan.total_amount) > 0
                                                        ? Math.floor((toNumber(loan.paid_amount) * 100) / toNumber(loan.total_amount))
                                                        : 0
                                                }
                                            />
                                        </Td>
                                        <Td>
                                            <ToneBadge tone={loan.status_tone} dot>
                                                {loan.status_label}
                                            </ToneBadge>
                                        </Td>
                                    </tr>
                                ))}
                                {loans.length === 0 && <EmptyRow colSpan={5} text="Sin préstamos." />}
                            </DataTable>
                        </Panel>

                        <Panel className="overflow-hidden">
                            <PanelHeader title="Empeños" />
                            <DataTable
                                head={
                                    <>
                                        <Th>Empeño</Th>
                                        <Th>Prendas</Th>
                                        <Th align="right">Capital</Th>
                                        <Th>Estado</Th>
                                    </>
                                }
                            >
                                {pawns.map((pawn) => (
                                    <tr key={pawn.code}>
                                        <Td>
                                            <Link
                                                href={route('admin.pawns.show', pawn.code)}
                                                className="text-primary font-mono font-semibold hover:underline"
                                            >
                                                {pawn.number}
                                            </Link>
                                            <p className="text-muted-foreground text-xs">Vence {formatDay(pawn.due_date)}</p>
                                        </Td>
                                        <Td className="max-w-64 truncate">{pawn.items}</Td>
                                        <Td align="right">{money(pawn.principal_balance)}</Td>
                                        <Td>
                                            <ToneBadge tone={pawn.status_tone} dot>
                                                {pawn.status_label}
                                            </ToneBadge>
                                        </Td>
                                    </tr>
                                ))}
                                {pawns.length === 0 && <EmptyRow colSpan={4} text="Sin empeños." />}
                            </DataTable>
                        </Panel>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel className="overflow-hidden">
                            <PanelHeader
                                icon={MapPin}
                                title="Lugares"
                                description="Dónde encontrar al cliente: domicilio, negocio, trabajo."
                                aside={
                                    can('clientes.editar') && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                setEditing(null);
                                                setFormOpen(true);
                                            }}
                                        >
                                            <Plus /> Agregar
                                        </Button>
                                    )
                                }
                            />
                            <div className="p-3">
                                <PointsMap apiKey={googleMapsKey} markers={markers} className="h-72 w-full" />
                            </div>
                            <div className="divide-y border-t">
                                {customer.address && (
                                    <PlaceRow
                                        type="home"
                                        label="Domicilio"
                                        address={customer.address}
                                        lat={customer.latitude}
                                        lng={customer.longitude}
                                        note="Se edita en la ficha del cliente"
                                    />
                                )}
                                {addresses.map((address) => (
                                    <PlaceRow
                                        key={address.id}
                                        type={address.type}
                                        label={address.type_label}
                                        address={address.address}
                                        lat={address.latitude}
                                        lng={address.longitude}
                                        note={[address.reference, address.visit_hours && `Horario: ${address.visit_hours}`]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        photo={imageUrl(address.photo)}
                                        onEdit={
                                            can('clientes.editar')
                                                ? () => {
                                                      setEditing(address);
                                                      setFormOpen(true);
                                                  }
                                                : undefined
                                        }
                                        onDelete={can('clientes.editar') ? () => setDeleting(address) : undefined}
                                    />
                                ))}
                            </div>
                        </Panel>

                        <Panel>
                            <PanelHeader title="Datos" />
                            <div className="grid grid-cols-2 gap-4 p-4">
                                <Detail label="Nacimiento">{customer.birth_date ? formatDay(customer.birth_date) : '—'}</Detail>
                                <Detail label="Correo">{customer.email ?? '—'}</Detail>
                                <Detail label="Registrado">{formatDay(customer.created_at)}</Detail>
                                <Detail label="Por">{customer.registered_by?.name ?? '—'}</Detail>
                            </div>
                            {customer.notes && <p className="border-t px-4 py-3 text-sm whitespace-pre-line">{customer.notes}</p>}
                        </Panel>
                    </div>
                </div>
            </div>

            <AddressFormDialog
                open={formOpen}
                onClose={() => setFormOpen(false)}
                customerCode={customer.code}
                address={editing}
                types={addressTypes}
                googleMapsKey={googleMapsKey}
            />
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title={`¿Eliminar ${deleting?.type_label.toLowerCase()}?`}
                description={deleting?.address}
                confirmLabel="Eliminar"
                destructive
                onConfirm={(done) =>
                    deleting &&
                    router.delete(route('admin.customers.addresses.destroy', [customer.code, deleting.id]), { preserveScroll: true, onFinish: done })
                }
            />
        </AdminLayout>
    );
}

function PlaceRow({
    type,
    label,
    address,
    lat,
    lng,
    note,
    photo,
    onEdit,
    onDelete,
}: {
    type: string;
    label: string;
    address: string;
    lat: string | null;
    lng: string | null;
    note?: string;
    photo?: string | null;
    onEdit?: () => void;
    onDelete?: () => void;
}) {
    const style = PLACE_STYLES[type] ?? PLACE_STYLES.other;

    return (
        <div className="flex items-start gap-3 px-4 py-3">
            {photo ? (
                <img src={photo} alt={label} className="size-11 shrink-0 rounded-md object-cover" />
            ) : (
                <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-sm font-bold text-white"
                    style={{ backgroundColor: style.color }}
                >
                    {style.label}
                </span>
            )}
            <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{label}</p>
                <p className="text-muted-foreground text-xs">{address}</p>
                {note && <p className="text-muted-foreground text-xs">{note}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
                {lat && lng && (
                    <a
                        href={directionsUrl(lat, lng)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:bg-muted rounded-md p-1.5"
                        aria-label="Cómo llegar"
                    >
                        <Navigation className="size-4" />
                    </a>
                )}
                {onEdit && (
                    <button type="button" onClick={onEdit} className="text-muted-foreground hover:bg-muted rounded-md p-1.5" aria-label="Editar">
                        <Pencil className="size-4" />
                    </button>
                )}
                {onDelete && (
                    <button
                        type="button"
                        onClick={onDelete}
                        className="text-muted-foreground hover:bg-muted rounded-md p-1.5 hover:text-rose-600"
                        aria-label="Eliminar"
                    >
                        <Trash2 className="size-4" />
                    </button>
                )}
            </div>
        </div>
    );
}

function AddressFormDialog({
    open,
    onClose,
    customerCode,
    address,
    types,
    googleMapsKey,
}: {
    open: boolean;
    onClose: () => void;
    customerCode: string;
    address: Address | null;
    types: Option[];
    googleMapsKey: string | null;
}) {
    const { data, setData, post, processing, errors, clearErrors } = useForm<{
        type: string;
        address: string;
        reference: string;
        visit_hours: string;
        latitude: string;
        longitude: string;
        photo: File | null;
    }>({ type: 'business', address: '', reference: '', visit_hours: '', latitude: '', longitude: '', photo: null });

    useEffect(() => {
        if (!open) return;
        clearErrors();
        setData({
            type: address?.type ?? String(types[0]?.id ?? 'business'),
            address: address?.address ?? '',
            reference: address?.reference ?? '',
            visit_hours: address?.visit_hours ?? '',
            latitude: address?.latitude ?? '',
            longitude: address?.longitude ?? '',
            photo: null,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, address]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        const url = address
            ? route('admin.customers.addresses.update', [customerCode, address.id])
            : route('admin.customers.addresses.store', customerCode);
        post(url, { preserveScroll: true, forceFormData: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>{address ? 'Editar lugar' : 'Agregar lugar'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Tipo" required error={errors.type}>
                            <SimpleSelect options={types} value={data.type} onChange={(v) => setData('type', v)} />
                        </Field>
                        <Field label="Horario para visitar" error={errors.visit_hours}>
                            <Input value={data.visit_hours} onChange={(e) => setData('visit_hours', e.target.value)} placeholder="Ej: 8:00 a 12:00" />
                        </Field>
                        <Field label="Dirección" required error={errors.address} className="sm:col-span-2">
                            <Input value={data.address} onChange={(e) => setData('address', e.target.value)} placeholder="Calle, número, barrio" />
                        </Field>
                        <Field label="Referencia" error={errors.reference} className="sm:col-span-2">
                            <Input
                                value={data.reference}
                                onChange={(e) => setData('reference', e.target.value)}
                                placeholder="Ej: frente a la plaza, puesto 14 del mercado"
                            />
                        </Field>
                    </div>
                    <LocationPicker
                        apiKey={googleMapsKey}
                        latitude={data.latitude}
                        longitude={data.longitude}
                        onChange={(latitude, longitude) => setData((d) => ({ ...d, latitude, longitude }))}
                        latitudeError={errors.latitude}
                        longitudeError={errors.longitude}
                    />
                    <Field label="Foto de la fachada (opcional)" error={errors.photo}>
                        <label className="hover:bg-muted h-control flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-sm">
                            <Camera className="text-muted-foreground size-4" />
                            <span className="truncate">{data.photo ? data.photo.name : 'Tomar o elegir foto'}</span>
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="sr-only"
                                onChange={(e) => setData('photo', e.target.files?.[0] ?? null)}
                            />
                        </label>
                    </Field>
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="animate-spin" />}
                            Guardar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
