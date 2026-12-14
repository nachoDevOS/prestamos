<?php

/*
| CONFIGURACIÓN DEL NEGOCIO DE PRÉSTAMOS
|
| 'defaults': valores iniciales de Configuración. Desde el panel (Administración → Configuración) se pueden
| cambiar y se guardan en la tabla settings: App\Models\Setting::get('gold_prices') devuelve el guardado o este.
*/

return [

    'defaults' => [
        'company_name' => env('APP_NAME', 'Préstamos'),
        'company_branch' => null,
        'company_phone' => null,
        'company_address' => null,
        // Texto al pie de los recibos
        'receipt_footer' => 'Gracias por su puntualidad.',
        // Precio de compra del oro en Bs por gramo, según quilataje (null = sin precio). Configuración permite agregar o quitar quilatajes
        'gold_prices' => ['10' => 180, '14' => 250, '18' => 320, '21' => null, '22' => null, '24' => 430],
        // Bs por gramo de plata según su ley (925 = plata esterlina). Configuración permite agregar o quitar leyes
        'silver_prices' => ['900' => null, '925' => null, '950' => null],
        // Un cobro o visita registrado a más de estos metros del cliente queda marcado como "lejos" para revisión
        'geofence_meters' => 300,
    ],

    // Valores permitidos al agregar un quilataje de oro (1 a 24 K) o una ley de plata (100 a 999 milésimas) en Configuración
    'metal_grades' => [
        'gold_prices' => ['min' => 1, 'max' => 24],
        'silver_prices' => ['min' => 100, 'max' => 999],
    ],

    // Billetes y monedas de Bolivia para el conteo de apertura y cierre de caja (de mayor a menor)
    'denominations' => ['200', '100', '50', '20', '10', '5', '2', '1', '0.50', '0.20', '0.10'],

    // Cada cuántos segundos la app del cobrador envía su posición
    'tracking_interval_seconds' => 60,

    // Un cobrador se muestra "en línea" en el mapa si envió su posición en los últimos N minutos
    'online_minutes' => 10,

];
