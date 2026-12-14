<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Database\Factories\PawnContractFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PawnContract extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    /** @use HasFactory<PawnContractFactory> */
    use HasFactory;

    protected $fillable = ['pdf_base64', 'sha256', 'reconstructed'];

    protected $hidden = ['pdf_base64'];

    protected function casts(): array
    {
        return ['reconstructed' => 'boolean'];
    }

    protected static function booted(): void
    {
        static::updating(function (self $contract): void {
            if ($contract->isDirty(['pawn_id', 'pdf_base64', 'sha256', 'reconstructed'])) {
                throw new LogicException('El contrato emitido no se puede modificar.');
            }
        });
    }

    public function pawn(): BelongsTo
    {
        return $this->belongsTo(Pawn::class)->withTrashed();
    }

    public function pdf(): string
    {
        $bytes = base64_decode($this->pdf_base64, true);
        if ($bytes === false || ! hash_equals($this->sha256, hash('sha256', $bytes))) {
            throw new LogicException('Falló la verificación de integridad del contrato.');
        }

        return $bytes;
    }
}
