<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPublicCode;
use Database\Factories\LoanAttachmentFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Foto o PDF adjunto a un préstamo. El archivo vive en un disco privado y solo se entrega
 * por LoanAttachmentController a quien tenga prestamos.ver. Quitarlo es borrado lógico: el archivo se conserva.
 */
class LoanAttachment extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<LoanAttachmentFactory> */
    use HasFactory;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    /** Tipos aceptados: fotos y PDF. */
    public const MIMES = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

    /** Cantidad máxima de adjuntos vigentes por préstamo. El peso por archivo es UPLOAD_MAX_MB. */
    public const MAX_PER_LOAN = 10;

    protected $fillable = ['loan_id', 'disk', 'path', 'original_name', 'mime_type', 'size'];

    protected $hidden = ['disk', 'path'];

    protected function casts(): array
    {
        return [
            'size' => 'integer',
        ];
    }

    public function loan(): BelongsTo
    {
        return $this->belongsTo(Loan::class);
    }

    public function isImage(): bool
    {
        return str_starts_with($this->mime_type, 'image/');
    }
}
