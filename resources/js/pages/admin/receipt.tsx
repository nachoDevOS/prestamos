import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { money } from '@/lib/money';
import { type CompanySettings, type Receipt } from '@/types/admin/lending';
import { Head } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import { useEffect } from 'react';

/*
 * PÁGINA: Recibo para imprimir (impresora térmica de 80 mm o A4). Sin menú del panel.
 * La usan los cobros de préstamos, empeños y ventas de inventario.
 * Se abre en otra pestaña y lanza la impresión sola.
 */

interface Props {
    receipt: Receipt;
    company: CompanySettings;
}

export default function ReceiptPage({ receipt, company }: Props) {
    useEffect(() => {
        const timer = setTimeout(() => window.print(), 400);
        return () => clearTimeout(timer);
    }, []);

    return (
        <>
            <Head title={`${receipt.title} ${receipt.number}`} />
            <style>
                {
                    '@page { size: 80mm auto; margin: 4mm; } @media print { .no-print { display: none !important; } body { background: #fff !important; } }'
                }
            </style>
            <div className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
                <div className="no-print mx-auto mb-4 flex max-w-[80mm] justify-center gap-2">
                    <Button onClick={() => window.print()} className="btn-brand">
                        <Printer /> Imprimir
                    </Button>
                    <Button variant="outline" onClick={() => window.close()}>
                        Cerrar
                    </Button>
                </div>

                <article className="relative mx-auto w-[80mm] bg-white p-4 font-mono text-[12px] leading-snug text-black shadow print:shadow-none">
                    {receipt.voided && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <span className="-rotate-12 rounded border-4 border-red-600 px-3 text-3xl font-black text-red-600 opacity-70">
                                ANULADO
                            </span>
                        </div>
                    )}
                    <header className="text-center">
                        <p className="text-sm font-bold uppercase">{company.company_name}</p>
                        {company.company_address && <p>{company.company_address}</p>}
                        {company.company_phone && <p>Tel. {company.company_phone}</p>}
                    </header>

                    <div className="my-2 border-t border-dashed border-black" />
                    <p className="text-center font-bold uppercase">{receipt.title}</p>
                    <p className="text-center">N° {receipt.number}</p>
                    <p className="text-center">{formatDateTime(receipt.date)}</p>
                    <div className="my-2 border-t border-dashed border-black" />

                    <p className="wrap-anywhere">
                        <span className="font-bold">Cliente:</span> {receipt.customer}
                    </p>
                    {receipt.document && (
                        <p>
                            <span className="font-bold">CI:</span> {receipt.document}
                        </p>
                    )}
                    <div className="my-2 border-t border-dashed border-black" />

                    {receipt.lines.map((line) => (
                        <div key={line.label} className="flex justify-between gap-2">
                            <span className="wrap-anywhere min-w-0">{line.label}</span>
                            <span className="text-right">{line.value}</span>
                        </div>
                    ))}

                    <div className="my-2 border-t border-dashed border-black" />
                    <div className="flex justify-between text-base font-bold">
                        <span>TOTAL</span>
                        <span>{money(receipt.total)}</span>
                    </div>
                    <div className="my-2 border-t border-dashed border-black" />

                    {receipt.cashier && <p>Atendió: {receipt.cashier}</p>}
                    <div className="mt-8 border-t border-black pt-1 text-center">Firma del cliente</div>
                    {company.receipt_footer && <p className="mt-3 text-center">{company.receipt_footer}</p>}
                </article>
            </div>
        </>
    );
}
