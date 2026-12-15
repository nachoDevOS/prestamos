<?php

/*
|--------------------------------------------------------------------------
| Límite de subida de archivos
|--------------------------------------------------------------------------
|
| Un solo tope, en MB, para toda foto o archivo del sistema (clientes, fachadas, prendas, inventario,
| visitas y adjuntos de préstamos). Lo valida el servidor y las pantallas lo reciben como `uploads`.
| PHP también limita (upload_max_filesize y post_max_size en php.ini): deben ser iguales o mayores.
|
*/

return [

    'max_mb' => (int) env('UPLOAD_MAX_MB', 5),

];
