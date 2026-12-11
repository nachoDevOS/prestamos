/**
 * CRONOGRAMA DE CUOTAS con su estado: pagada, vencida (con mora), hoy, pendiente o pago parcial.
 * Lo usan la ficha del préstamo (panel) y la app del cobrador.
 */
import { DataTable, Td, Th } from '@/components/admin/common/data-table';
import { ToneBadge, type BadgeTone } from '@/components/admin/common/tone-badge';
import { formatDay, localToday } from '@/lib/format';
import { money, toNumber } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type Installment } from '@/types/admin/lending';

export function installmentState(installment: Installment, today = localToday()): { label: string; tone: BadgeTone } {
    const pending = toNumber(installment.amount) - toNumber(installment.paid_amount);
    if (pending <= 0) return { label: 'Pagada', tone: 'green' };
    if (installment.due_date < today) return { label: 'Vencida', tone: 'red' };
    if (installment.due_date === today) return { label: 'Hoy', tone: 'amber' };
    if (toNumber(installment.paid_amount) > 0) return { label: 'Parcial', tone: 'blue' };
    return { label: 'Pendiente', tone: 'slate' };
}

export function InstallmentsTable({ installments }: { installments: Installment[] }) {
    const today = localToday();

    return (
        <DataTable
            head={
                <>
                    <Th>N°</Th>
                    <Th>Vence</Th>
                    <Th align="right">Cuota</Th>
                    <Th align="right">Pagado</Th>
                    <Th align="right">Mora</Th>
                    <Th>Estado</Th>
                </>
            }
        >
            {installments.map((installment) => {
                const state = installmentState(installment, today);
                const lateFee = toNumber(installment.late_fee);
                const lateFeePending = lateFee - toNumber(installment.late_fee_paid);

                return (
                    <tr key={installment.number} className={cn(state.label === 'Hoy' && 'bg-amber-50/60 dark:bg-amber-500/5')}>
                        <Td className="num font-medium">{installment.number}</Td>
                        <Td className="whitespace-nowrap">{formatDay(installment.due_date, { weekday: 'short', day: '2-digit', month: 'short' })}</Td>
                        <Td align="right">{money(installment.amount)}</Td>
                        <Td align="right" className={cn(toNumber(installment.paid_amount) === 0 && 'text-muted-foreground')}>
                            {money(installment.paid_amount)}
                        </Td>
                        <Td
                            align="right"
                            className={cn(lateFeePending > 0 ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-muted-foreground')}
                        >
                            {lateFee > 0 ? money(lateFee) : '—'}
                        </Td>
                        <Td>
                            <ToneBadge tone={state.tone} dot>
                                {state.label}
                            </ToneBadge>
                        </Td>
                    </tr>
                );
            })}
        </DataTable>
    );
}
