<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Loan;
use App\Models\LoanAttachment;
use App\Services\LoanAttachmentService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * ADJUNTOS DEL PRÉSTAMO desde la ficha: subir (prestamos.crear), ver o descargar (prestamos.ver) y quitar (prestamos.crear).
 * Los archivos no tienen dirección pública: siempre pasan por show(), que revisa el permiso.
 */
class LoanAttachmentController extends Controller
{
    public function __construct(private LoanAttachmentService $attachments) {}

    public function store(Request $request, Loan $loan): RedirectResponse
    {
        $request->validate(LoanAttachmentService::rules(required: true), LoanAttachmentService::messages(), ['attachment' => 'archivo']);
        $added = $this->attachments->attach($loan, $request->file('attachment'));

        return back()->with('success', "Se adjuntó {$added->original_name}.");
    }

    /** GET …/attachments/{attachment}?download=1 — muestra el archivo en el navegador o lo descarga. */
    public function show(Request $request, Loan $loan, LoanAttachment $attachment): StreamedResponse
    {
        abort_unless($attachment->loan_id === $loan->id, 404);
        $disk = Storage::disk($attachment->disk);
        abort_unless($disk->exists($attachment->path), 404);

        return $disk->response(
            $attachment->path,
            $attachment->original_name,
            ['Content-Type' => $attachment->mime_type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store'],
            $request->boolean('download') ? 'attachment' : 'inline',
        );
    }

    public function destroy(Loan $loan, LoanAttachment $attachment): RedirectResponse
    {
        abort_unless($attachment->loan_id === $loan->id, 404);
        $this->attachments->remove($attachment);

        return back()->with('success', "Se quitó el archivo {$attachment->original_name}.");
    }
}
