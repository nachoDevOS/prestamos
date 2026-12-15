/**
 * Pieza de Préstamos: archivos adjuntos en la ficha. Ver y descargar con prestamos.ver; subir y quitar con prestamos.crear.
 * Los archivos no tienen dirección pública: se abren por admin.loans.attachments.show, que revisa el permiso.
 * Quitar es borrado lógico (LoanAttachmentService::remove): el archivo y el registro de quién lo quitó se conservan.
 */
import { ConfirmDialog } from '@/components/admin/common/confirm-dialog';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { ATTACHMENT_ACCEPT, MAX_LOAN_ATTACHMENTS, formatBytes, useAttachmentCheck } from '@/components/admin/lending/attachment-picker';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { type SharedData } from '@/types';
import { type LoanAttachmentRow } from '@/types/admin/lending';
import { router, usePage } from '@inertiajs/react';
import { Download, FileText, LoaderCircle, Paperclip, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

interface LoanAttachmentsProps {
    loanCode: string;
    attachments: LoanAttachmentRow[];
    canManage: boolean;
}

export function LoanAttachments({ loanCode, attachments, canManage }: LoanAttachmentsProps) {
    const { errors } = usePage<SharedData & { errors: Record<string, string> }>().props;
    const inputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [localError, setLocalError] = useState<string>();
    const [removing, setRemoving] = useState<LoanAttachmentRow | null>(null);
    const checker = useAttachmentCheck();
    const room = MAX_LOAN_ATTACHMENTS - attachments.length;
    const serverError = errors.attachment;

    const fileUrl = (attachment: LoanAttachmentRow, download = false) =>
        route('admin.loans.attachments.show', { loan: loanCode, attachment: attachment.code, ...(download ? { download: 1 } : {}) });

    /** Sube un archivo por vez. */
    const upload = (file: File | undefined) => {
        if (!file) return;
        const error = checker.check(file);
        setLocalError(error);
        if (error) return;
        router.post(
            route('admin.loans.attachments.store', loanCode),
            { attachment: file },
            { forceFormData: true, preserveScroll: true, onStart: () => setUploading(true), onFinish: () => setUploading(false) },
        );
    };

    return (
        <Panel>
            <PanelHeader
                icon={Paperclip}
                title="Archivos"
                description="Fotos y PDF del préstamo: CI, boletas, garantías…"
                aside={
                    canManage && (
                        <>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={uploading || room <= 0}
                                onClick={() => inputRef.current?.click()}
                                title={room <= 0 ? `Máximo ${MAX_LOAN_ATTACHMENTS} archivos` : undefined}
                            >
                                {uploading ? <LoaderCircle className="animate-spin" /> : <Upload />} Subir
                            </Button>
                            <input
                                ref={inputRef}
                                type="file"
                                accept={ATTACHMENT_ACCEPT}
                                className="hidden"
                                onChange={(e) => {
                                    upload(e.target.files?.[0]);
                                    e.target.value = '';
                                }}
                            />
                        </>
                    )
                }
            />
            {(localError || serverError) && <InputError className="px-4 pt-3" message={localError ?? serverError} />}
            {attachments.length === 0 ? (
                <p className="text-muted-foreground px-4 py-6 text-center text-sm">Sin archivos adjuntos.</p>
            ) : (
                <ul className="divide-y">
                    {attachments.map((attachment) => (
                        <li key={attachment.code} className="flex items-center gap-3 px-4 py-2.5">
                            <a
                                href={fileUrl(attachment)}
                                target="_blank"
                                rel="noopener"
                                className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border"
                                aria-label={`Abrir ${attachment.original_name}`}
                            >
                                {attachment.is_image ? (
                                    <img src={fileUrl(attachment)} alt="" loading="lazy" className="size-full object-cover" />
                                ) : (
                                    <FileText className="text-muted-foreground size-5" />
                                )}
                            </a>
                            <div className="min-w-0 flex-1">
                                <a
                                    href={fileUrl(attachment)}
                                    target="_blank"
                                    rel="noopener"
                                    className="block truncate text-sm font-medium hover:underline"
                                    title={attachment.original_name}
                                >
                                    {attachment.original_name}
                                </a>
                                <p className="text-muted-foreground truncate text-xs">
                                    <span className="num">{formatBytes(attachment.size)}</span> · {formatDateTime(attachment.created_at)}
                                    {attachment.registered_by && ` · ${attachment.registered_by}`}
                                </p>
                            </div>
                            <RowActions>
                                <a
                                    href={fileUrl(attachment, true)}
                                    aria-label={`Descargar ${attachment.original_name}`}
                                    className="btn-icon btn-icon-download"
                                >
                                    <Download />
                                </a>
                                {canManage && <ActionButton icon={Trash2} tone="danger" label="Quitar" onClick={() => setRemoving(attachment)} />}
                            </RowActions>
                        </li>
                    ))}
                </ul>
            )}
            <ConfirmDialog
                open={removing !== null}
                onClose={() => setRemoving(null)}
                title="¿Quitar el archivo?"
                description={removing ? `${removing.original_name} dejará de verse en el préstamo. Queda registrado quién lo quitó.` : undefined}
                confirmLabel="Quitar"
                destructive
                onConfirm={(done) =>
                    removing &&
                    router.delete(route('admin.loans.attachments.destroy', { loan: loanCode, attachment: removing.code }), {
                        preserveScroll: true,
                        onFinish: done,
                    })
                }
            />
        </Panel>
    );
}
