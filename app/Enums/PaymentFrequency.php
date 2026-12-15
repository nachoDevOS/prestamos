<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;
use Carbon\CarbonInterface;

/** Cada cuánto paga el cliente una cuota del préstamo. */
enum PaymentFrequency: string
{
    use HasOptions;

    case Daily = 'daily';
    case Weekly = 'weekly';
    case Biweekly = 'biweekly';
    case Monthly = 'monthly';

    public function label(): string
    {
        return match ($this) {
            self::Daily => 'Diario',
            self::Weekly => 'Semanal',
            self::Biweekly => 'Quincenal',
            self::Monthly => 'Mensual',
        };
    }

    /** Nombre de cada cuota: "24 días", "8 semanas"… */
    public function unit(int $count): string
    {
        return match ($this) {
            self::Daily => $count === 1 ? 'día' : 'días',
            self::Weekly => $count === 1 ? 'semana' : 'semanas',
            self::Biweekly => $count === 1 ? 'quincena' : 'quincenas',
            self::Monthly => $count === 1 ? 'mes' : 'meses',
        };
    }

    /**
     * Días de cobro que cubre una cuota, según cuántos días a la semana se cobra (igual en loans/create.tsx).
     * Cobrando de lunes a sábado (6): semana = 6, quincena = 13, mes = 26.
     */
    public function collectionDays(int $weekdaysPerWeek = 6): int
    {
        $perWeek = max(1, min(7, $weekdaysPerWeek));

        return match ($this) {
            self::Daily => 1,
            self::Weekly => $perWeek,
            self::Biweekly => (int) round($perWeek * 15 / 7),
            self::Monthly => (int) round($perWeek * 30 / 7),
        };
    }

    /**
     * Cuotas que resultan de repartir un plazo en días de cobro: 24 días (Lun a Sáb) = 24 diarias = 4 semanales
     * ≈ 2 quincenales ≈ 1 mensual. Se redondea a la cuota más cercana y nunca baja de 1.
     */
    public function installmentsFor(int $termDays, int $weekdaysPerWeek = 6): int
    {
        return max(1, (int) round($termDays / $this->collectionDays($weekdaysPerWeek)));
    }

    /** Fecha de la cuota siguiente (sin saltar feriados: eso lo hace LoanCalculator). */
    public function next(CarbonInterface $date): CarbonInterface
    {
        return match ($this) {
            self::Daily => $date->addDay(),
            self::Weekly => $date->addWeek(),
            self::Biweekly => $date->addDays(15),
            self::Monthly => $date->addMonthNoOverflow(),
        };
    }
}
