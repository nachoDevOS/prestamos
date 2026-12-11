<?php

use App\Http\Controllers\Field\CollectorController;
use Illuminate\Support\Facades\Route;

/*
| RUTAS DE LA APP DEL COBRADOR (pantalla para celular, sin el menú del panel)
| Controlador: app/Http/Controllers/Field   ·   Páginas: resources/js/pages/field
*/

Route::middleware('auth')->prefix('cobrador')->name('field.')->group(function () {
    Route::get('/', [CollectorController::class, 'index'])->name('index')->middleware('can:cobranza.ver');
    Route::post('location', [CollectorController::class, 'location'])->name('location')->middleware('can:cobranza.ver');
    Route::get('loans/{loan}', [CollectorController::class, 'show'])->name('loans.show')->middleware('can:cobranza.ver');
    Route::post('loans/{loan}/pay', [CollectorController::class, 'pay'])->name('loans.pay')->middleware('can:cobranza.cobrar');
    Route::post('loans/{loan}/visit', [CollectorController::class, 'visit'])->name('loans.visit')->middleware('can:cobranza.cobrar');
    Route::get('loans/{loan}/payments/{payment}/receipt', [CollectorController::class, 'receipt'])->name('receipt')->middleware('can:cobranza.ver');
});
