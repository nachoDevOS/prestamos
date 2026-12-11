<?php

namespace App\Support;

/**
 * Distancia entre dos puntos del mapa (fórmula de haversine), en metros.
 */
final class Geo
{
    private const EARTH_RADIUS_METERS = 6371000;

    public static function distance(float $lat1, float $lng1, float $lat2, float $lng2): int
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return (int) round(self::EARTH_RADIUS_METERS * 2 * atan2(sqrt($a), sqrt(1 - $a)));
    }

    /**
     * Distancia al punto más cercano de la lista, o null si no hay puntos.
     *
     * @param  iterable<array{lat: float, lng: float}>  $points
     */
    public static function nearest(float $lat, float $lng, iterable $points): ?int
    {
        $best = null;
        foreach ($points as $point) {
            $distance = self::distance($lat, $lng, $point['lat'], $point['lng']);
            $best = $best === null ? $distance : min($best, $distance);
        }

        return $best;
    }
}
