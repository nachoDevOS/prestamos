/**
 * HOOK: tope de subida de fotos y archivos, el mismo que valida Laravel (UPLOAD_MAX_MB del .env, config/uploads.php).
 * Sirve para avisar antes de enviar; el servidor vuelve a validar siempre.
 *
 *   const limits = useUploadLimits();
 *   const error = limits.sizeError(file);   // "La foto no puede pesar más de 5 MB." o undefined
 */
import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';

export function useUploadLimits() {
    const { uploads } = usePage<SharedData>().props;
    const maxMb = uploads?.max_mb ?? 5;

    return {
        maxMb,
        /** Mensaje si el archivo pasa el tope (texto igual al del servidor). */
        sizeError: (file: File, label = 'La foto'): string | undefined =>
            file.size > maxMb * 1024 * 1024 ? `${label} no puede pesar más de ${maxMb} MB.` : undefined,
    };
}
