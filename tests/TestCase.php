<?php

namespace Tests;

use App\Models\Setting;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Las pruebas no cargan JS/CSS: así corren sin "npm run build" ni "npm run dev"
        $this->withoutVite();

        // La configuración leída queda en memoria: cada prueba empieza sin lo que dejó la anterior
        Setting::flush();
    }
}
