/**
 * Pieza de Préstamos: elegir UNA foto o PDF para adjuntar a la solicitud (CI, boleta, garantía…).
 * Solo prepara el archivo: Laravel lo valida y lo guarda con LoanAttachmentService. Más archivos, desde la ficha.
 * Tipos = LoanAttachment::MIMES; peso = UPLOAD_MAX_MB; cantidad por préstamo = LoanAttachment::MAX_PER_LOAN.
 */
import InputError from '@/components/shared/input-error';
import { useUploadLimits } from '@/hooks/use-upload-limits';
import { cn } from '@/lib/utils';
import { FileText, ImageIcon, Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';

/** Igual que LoanAttachment::MAX_PER_LOAN. */
export const MAX_LOAN_ATTACHMENTS = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const ATTACHMENT_ACCEPT = ALLOWED_TYPES.join(',');

/** 1536 → "1,5 KB" */
export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('es-BO', { maximumFractionDigits: 1 })} KB`;
    return `${(bytes / 1024 / 1024).toLocaleString('es-BO', { maximumFractionDigits: 1 })} MB`;
}

/** Hook: revisa tipo y peso de un adjunto. Devuelve el mensaje de error o undefined. */
export function useAttachmentCheck() {
    const limits = useUploadLimits();
    return {
        maxMb: limits.maxMb,
        check: (file: File): string | undefined =>
            !ALLOWED_TYPES.includes(file.type) ? 'Solo se aceptan fotos (JPG, PNG, WEBP) o PDF.' : limits.sizeError(file, 'El archivo'),
    };
}

interface AttachmentPickerProps {
    file: File | null;
    onChange: (file: File | null) => void;
    error?: string;
}

export function AttachmentPicker({ file, onChange, error }: AttachmentPickerProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const [localError, setLocalError] = useState<string>();
    const attachment = useAttachmentCheck();

    const pick = (candidate: File | undefined) => {
        if (!candidate) return;
        const rejected = attachment.check(candidate);
        setLocalError(rejected);
        if (!rejected) onChange(candidate);
    };

    const Icon = file?.type === 'application/pdf' ? FileText : ImageIcon;

    return (
        <div className="grid gap-2">
            {file ? (
                <div className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                    <Icon className="text-muted-foreground size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="num text-muted-foreground shrink-0 text-xs">{formatBytes(file.size)}</span>
                    <button
                        type="button"
                        aria-label={`Quitar ${file.name}`}
                        onClick={() => onChange(null)}
                        className="text-muted-foreground hover:text-destructive shrink-0 rounded p-1 transition-colors"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        pick(e.dataTransfer.files[0]);
                    }}
                    className={cn(
                        'text-muted-foreground hover:text-primary flex items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-5 text-left transition-colors',
                        dragging ? 'border-primary bg-primary/5' : 'border-border bg-muted/40',
                    )}
                >
                    <Paperclip className="size-6 shrink-0" />
                    <span className="grid">
                        <span className="text-sm font-medium">{dragging ? 'Suelta el archivo aquí' : 'Arrastra un archivo o haz clic'}</span>
                        <span className="text-xs">Foto o PDF · hasta {attachment.maxMb} MB</span>
                    </span>
                </button>
            )}
            <input
                ref={inputRef}
                type="file"
                accept={ATTACHMENT_ACCEPT}
                className="hidden"
                onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = '';
                }}
            />
            <InputError message={localError ?? error} />
        </div>
    );
}
