/**
 * Pieza de Préstamos: resumen de la solicitud antes de registrarla (nueva solicitud).
 * Muestra lo que se va a guardar: cliente, condiciones, cuotas, fechas, renovación, archivos y observaciones.
 * No calcula nada propio: recibe la simulación que ya devolvió LoanController@quote.
 */
import { Detail } from '@/components/admin/common/data-table';
import { type PickedCustomer } from '@/components/admin/lending/customer-picker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDay } from '@/lib/format';
import { money, toNumber } from '@/lib/money';
import { type LoanProductOption, type Quote } from '@/types/admin/lending';
import { AlertTriangle, LoaderCircle } from 'lucide-react';

export interface LoanRequestSummary {
    customer: PickedCustomer;
    guarantor: PickedCustomer | null;
    product: LoanProductOption;
    loanDate: string;
    isPastDate: boolean;
    routeName: string | null;
    frequencyName: string;
    weekdaysLabel: string;
    termDays: number;
    installmentsLabel: string;
    collectionDayCount: number;
    principal: number;
    interestRate: number;
    quote: Quote;
    renewal: { number: string; balance: string } | null;
    netCash: number;
    attachments: number;
    notes: string;
}

interface LoanRequestConfirmProps {
    open: boolean;
    summary: LoanRequestSummary | null;
    processing: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

export function LoanRequestConfirm({ open, summary, processing, onClose, onConfirm }: LoanRequestConfirmProps) {
    return (
        <Dialog open={open && summary !== null} onOpenChange={(value) => !value && !processing && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Revisá la solicitud</DialogTitle>
                    <DialogDescription>Se registra como pendiente de aprobación. El dinero sale de caja recién al desembolsar.</DialogDescription>
                </DialogHeader>
                {summary && <SummaryBody summary={summary} />}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
                        Volver y corregir
                    </Button>
                    <Button type="button" className="btn-brand" onClick={onConfirm} disabled={processing}>
                        {processing && <LoaderCircle className="animate-spin" />}
                        Confirmar y registrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function SummaryBody({ summary: s }: { summary: LoanRequestSummary }) {
    const schedule = s.quote.schedule;
    const lateFee =
        s.product.late_fee_type === 'none'
            ? 'Sin mora'
            : `${s.product.late_fee_type === 'fixed' ? `${money(s.product.late_fee_value)}/día` : `${toNumber(s.product.late_fee_value)}%/día`} · gracia ${s.product.grace_days} d`;

    return (
        <div className="grid gap-4 text-sm">
            <Section title="Cliente">
                <Detail label="Titular">
                    {s.customer.full_name}
                    <span className="text-muted-foreground block text-xs font-normal">CI {s.customer.document}</span>
                </Detail>
                <Detail label="Garante">
                    {s.guarantor ? (
                        <>
                            {s.guarantor.full_name}
                            <span className="text-muted-foreground block text-xs font-normal">CI {s.guarantor.document}</span>
                        </>
                    ) : (
                        'Sin garante'
                    )}
                </Detail>
            </Section>

            <Section title="Condiciones">
                <Detail label="Tipo de préstamo">{s.product.name}</Detail>
                <Detail label="Fecha del préstamo">
                    {formatDay(s.loanDate, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                </Detail>
                <Detail label="Ruta">{s.routeName ?? 'Sin ruta (cobro en oficina)'}</Detail>
                <Detail label="Frecuencia">
                    {s.frequencyName} · {s.weekdaysLabel}
                </Detail>
                <Detail label="Plazo">
                    {s.termDays} días
                    <span className="text-muted-foreground block text-xs font-normal">
                        {s.installmentsLabel} · {s.collectionDayCount} días de cobro
                    </span>
                </Detail>
                <Detail label="Mora">{lateFee}</Detail>
            </Section>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-[var(--border)] sm:grid-cols-4">
                <Figure label="Monto" value={money(s.principal)} />
                <Figure label={`Interés (${s.interestRate}%)`} value={money(s.quote.interest)} />
                <Figure label="Total a pagar" value={money(s.quote.total)} strong />
                <Figure label={schedule.length === 1 ? 'Cuota única' : `${schedule.length} cuotas de`} value={money(s.quote.installment)} strong />
            </div>

            <Section title="Vencimientos">
                <Detail label="Primera cuota">
                    {formatDay(schedule[0]?.due_date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                </Detail>
                <Detail label="Última cuota">
                    {formatDay(schedule.at(-1)?.due_date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                </Detail>
            </Section>

            {s.isPastDate && (
                <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    La fecha del préstamo es anterior a hoy: al desembolsar, las cuotas con fecha pasada quedarán vencidas y pueden sumar mora.
                </p>
            )}

            <Section title="Entrega">
                {s.renewal ? (
                    <>
                        <Detail label="Renueva">
                            {s.renewal.number}
                            <span className="text-muted-foreground block text-xs font-normal">Saldo que se cancela: {money(s.renewal.balance)}</span>
                        </Detail>
                        <Detail label="Efectivo a entregar">{money(s.netCash)}</Detail>
                    </>
                ) : (
                    <Detail label="Desembolso">{money(s.netCash)}</Detail>
                )}
                <Detail label="Archivo">{s.attachments === 0 ? 'Ninguno' : '1 adjunto'}</Detail>
            </Section>

            {s.notes.trim() !== '' && (
                <div>
                    <p className="text-muted-foreground text-xs">Observaciones</p>
                    <p className="mt-0.5 whitespace-pre-line">{s.notes}</p>
                </div>
            )}
        </div>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="grid gap-2">
            <h3 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{title}</h3>
            <div className="grid gap-3 sm:grid-cols-2">{children}</div>
        </section>
    );
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
    return (
        <div className="bg-card px-3 py-2.5">
            <p className="text-muted-foreground text-xs">{label}</p>
            <p className={strong ? 'font-display num text-base font-bold' : 'num text-sm font-semibold'}>{value}</p>
        </div>
    );
}
