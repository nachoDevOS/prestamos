import { ActionButton } from '@/components/admin/common/row-actions';
import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';
import { useState } from 'react';

export function PrintPawnContract({ code, compact = false }: { code: string; compact?: boolean }) {
    const [printRequest, setPrintRequest] = useState(0);
    const contractUrl = route('admin.pawns.contract', code);
    const print = () => setPrintRequest((previous) => previous + 1);

    return (
        <>
            {compact ? (
                <ActionButton icon={Printer} label="Imprimir contrato" tone="print" onClick={print} />
            ) : (
                <Button variant="outline" size="sm" className="flex-1" onClick={print}>
                    <Printer /> Imprimir
                </Button>
            )}
            {printRequest > 0 && (
                <iframe
                    key={printRequest}
                    title="Imprimir contrato"
                    tabIndex={-1}
                    aria-hidden="true"
                    className="fixed bottom-0 left-0 size-px opacity-0"
                    src={contractUrl}
                    onLoad={(event) => {
                        const frame = event.currentTarget;
                        try {
                            frame.contentWindow?.print();
                        } catch {
                            window.open(contractUrl, '_blank', 'noopener');
                        }
                    }}
                />
            )}
        </>
    );
}
