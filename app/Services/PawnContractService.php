<?php

namespace App\Services;

use App\Models\Pawn;
use App\Models\PawnContract;
use App\Models\PawnItem;
use App\Models\Setting;
use App\Support\Money;
use BaconQrCode\Renderer\GDLibRenderer;
use BaconQrCode\Writer;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Drivers\Gd\Encoders\JpegEncoder;
use Intervention\Image\Exceptions\DecoderException;
use Intervention\Image\Exceptions\InvalidArgumentException;
use Intervention\Image\ImageManager;

class PawnContractService
{
    public function __construct(private PawnInterestSchedule $schedule) {}

    /**
     * Se emite dentro de la transacción del desembolso.
     */
    public function issue(Pawn $pawn, bool $reconstructed = false): PawnContract
    {
        if (! $pawn->disbursed_at) {
            throw ValidationException::withMessages(['pawn' => 'Primero se debe aprobar el empeño.']);
        }
        $pawn->load(['customer', 'items.category', 'registeredBy', 'approvedBy']);
        $photos = $pawn->items->mapWithKeys(fn (PawnItem $item): array => [$item->id => $item->contract_thumbnail ?? ($item->photo ? $this->thumbnail(null, $item->photo, $reconstructed) : null)]);
        $qr = (new Writer(new GDLibRenderer(232)))->writeString($pawn->code);
        $html = view('pawns.contract', [
            'pawn' => $pawn,
            'reconstructed' => $reconstructed,
            'company' => [
                'name' => config('app.name'),
                'branch' => Setting::get('company_branch'),
                'address' => Setting::get('company_address'),
                'phone' => Setting::get('company_phone'),
            ],
            'photos' => $photos,
            'qr' => 'data:image/png;base64,'.base64_encode($qr),
            'due' => $this->schedule->cutoff($pawn, $pawn->term_months),
            'monthly' => Money::format((int) round(Money::cents($pawn->principal) * (float) $pawn->monthly_interest_rate / 100)),
        ])->render();

        $options = new Options;
        $options->setIsJavascriptEnabled(false);
        $options->setIsRemoteEnabled(false);
        $options->setIsPhpEnabled(false);
        $pdf = new Dompdf($options);
        $pdf->setPaper('A4');
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->render();
        $pdf->getCanvas()->page_text(455, 802, 'Página {PAGE_NUM} de {PAGE_COUNT}', $pdf->getFontMetrics()->getFont('DejaVu Sans'), 8, [0.25, 0.25, 0.25]);
        $bytes = $pdf->output();

        return $pawn->contract()->create([
            'reconstructed' => $reconstructed,
            'pdf_base64' => base64_encode($bytes),
            'sha256' => hash('sha256', $bytes),
        ]);
    }

    public function thumbnail(?string $upload, ?string $path = null, bool $reconstructed = false): ?string
    {
        $images = new ImageManager(new Driver);
        try {
            $image = $upload ? $images->decodePath($upload) : $images->decodeBinary(Storage::disk()->get($path) ?? '');
            $thumbnail = $image->orient()->scaleDown(width: 320, height: 240)->encode(new JpegEncoder(quality: 85));

            return 'data:image/jpeg;base64,'.base64_encode((string) $thumbnail);
        } catch (DecoderException|InvalidArgumentException) {
            if ($reconstructed) {
                return null;
            }
            throw ValidationException::withMessages(['pawn' => 'No se pudo incluir la fotografía en el contrato. Revisá la imagen.']);
        }
    }
}
