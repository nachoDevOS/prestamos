<?php

namespace App\Services;

use App\Models\Loan;
use App\Models\LoanAttachment;
use App\Support\UploadLimits;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * ADJUNTOS DE PRÉSTAMOS: guarda una foto o PDF por vez en el disco del sistema (FILESYSTEM_DISK), como privado.
 * Nunca se comparte su dirección: se abren por LoanAttachmentController, que revisa el permiso.
 * Si falla la base, borra el archivo recién escrito para no dejar huérfanos.
 * Quitar un adjunto es borrado lógico: el archivo se conserva para la auditoría.
 */
class LoanAttachmentService
{
    /**
     * Reglas del campo `attachment` (un solo archivo).
     *
     * @return array<string, list<string>>
     */
    public static function rules(bool $required = false): array
    {
        return [
            'attachment' => [$required ? 'required' : 'nullable', 'file', 'mimes:'.implode(',', LoanAttachment::MIMES), UploadLimits::rule()],
        ];
    }

    /** @return array<string, string> */
    public static function messages(): array
    {
        return [
            'attachment.mimes' => 'Solo se aceptan fotos (JPG, PNG, WEBP) o PDF.',
            ...UploadLimits::messages(['attachment' => 'El archivo']),
        ];
    }

    public function attach(Loan $loan, ?UploadedFile $file): ?LoanAttachment
    {
        if ($file === null) {
            return null;
        }

        $disk = config('filesystems.default');
        $path = null;

        try {
            return DB::transaction(function () use ($loan, $file, $disk, &$path): LoanAttachment {
                Loan::whereKey($loan->id)->lockForUpdate()->firstOrFail();

                if ($loan->attachments()->count() >= LoanAttachment::MAX_PER_LOAN) {
                    throw ValidationException::withMessages(['attachment' => 'Se pueden adjuntar hasta '.LoanAttachment::MAX_PER_LOAN.' archivos por préstamo. Quitá alguno antes de subir otro.']);
                }

                // Privado aunque el disco suba lo demás como público (las fotos sí se muestran por URL directa)
                $path = $file->store('loans/'.now()->format('Y-m'), ['disk' => $disk, 'visibility' => 'private']);
                if ($path === false) {
                    $path = null;
                    throw ValidationException::withMessages(['attachment' => 'No se pudo guardar el archivo. Intentá de nuevo.']);
                }

                return $loan->attachments()->create([
                    'disk' => $disk,
                    'path' => $path,
                    'original_name' => mb_substr($file->getClientOriginalName(), 0, 200),
                    'mime_type' => $file->getMimeType() ?? 'application/octet-stream',
                    'size' => $file->getSize(),
                ]);
            });
        } catch (Throwable $exception) {
            if ($path !== null) {
                Storage::disk($disk)->delete($path);
            }

            throw $exception;
        }
    }

    public function remove(LoanAttachment $attachment): void
    {
        $attachment->delete();
    }
}
