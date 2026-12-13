<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Mora de las cuotas vencidas, cada madrugada. En el servidor: un cron con "php artisan schedule:run" cada minuto
Schedule::command('loans:late-fees')->dailyAt('00:10');
Schedule::command('pawns:interests')->dailyAt('00:01')->withoutOverlapping();
