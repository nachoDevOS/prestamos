<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CollectionRoute;
use App\Models\CollectionVisit;
use App\Models\CollectorLocation;
use App\Models\LoanPayment;
use App\Models\Setting;
use App\Models\User;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * MONITOREO: mapa con la última posición de cada cobrador y sus cobros y visitas del día.
 * La pantalla se refresca sola cada 30 segundos. Permiso: monitoreo.ver
 */
class MonitorController extends Controller
{
    public function index(Request $request): Response
    {
        $date = rescue(fn () => CarbonImmutable::parse($request->input('date')), today()->toImmutable(), false);
        $onlineSince = now()->subMinutes((int) config('lending.online_minutes'));

        $collectorIds = CollectionRoute::whereNotNull('collector_id')->pluck('collector_id')
            ->merge(LoanPayment::where('channel', LoanPayment::CHANNEL_FIELD)->whereDate('paid_at', $date)->pluck('collector_id'))
            ->unique();

        $payments = LoanPayment::valid()->where('channel', LoanPayment::CHANNEL_FIELD)->whereDate('paid_at', $date)->with('loan.customer')->get();
        $visits = CollectionVisit::whereDate('visited_at', $date)->where('result', '!=', 'paid')->with('loan.customer')->get();

        // Última posición de cada cobrador en el día (una consulta por cobrador: son pocos)
        $collectors = User::whereIn('id', $collectorIds)->orderBy('name')->get(['id', 'name'])->map(function ($user) use ($date, $onlineSince, $payments, $visits) {
            $last = CollectorLocation::where('user_id', $user->id)->whereDate('recorded_at', $date)->latest('recorded_at')->first();
            $trail = CollectorLocation::where('user_id', $user->id)->whereDate('recorded_at', $date)->orderBy('recorded_at')->get(['latitude', 'longitude']);
            $own = $payments->where('collector_id', $user->id);

            return [
                'id' => $user->id,
                'name' => $user->name,
                'route' => CollectionRoute::where('collector_id', $user->id)->value('color') ?? '#0D6EFD',
                'last' => $last ? [
                    'lat' => (float) $last->latitude,
                    'lng' => (float) $last->longitude,
                    'at' => $last->recorded_at,
                    'battery' => $last->battery,
                    'online' => $last->recorded_at->greaterThanOrEqualTo($onlineSince),
                ] : null,
                'trail' => $trail->map(fn ($p) => ['lat' => (float) $p->latitude, 'lng' => (float) $p->longitude])->values(),
                'payments' => $own->count(),
                'collected' => Money::amount($own->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
                'visits' => $visits->where('collector_id', $user->id)->count(),
            ];
        })->values();

        $geofence = (int) Setting::get('geofence_meters');

        return Inertia::render('admin/monitor/index', [
            'date' => $date->toDateString(),
            'collectors' => $collectors,
            'events' => $payments->map(fn (LoanPayment $p) => [
                'kind' => 'payment',
                'collector_id' => $p->collector_id,
                'lat' => $p->latitude !== null ? (float) $p->latitude : null,
                'lng' => $p->longitude !== null ? (float) $p->longitude : null,
                'at' => $p->paid_at,
                'title' => $p->loan->customer->full_name,
                'detail' => 'Cobro Bs '.$p->amount,
                'far' => $p->distance_meters !== null && $p->distance_meters > $geofence,
                'distance' => $p->distance_meters,
                'loan_code' => $p->loan->code,
            ])->concat($visits->map(fn (CollectionVisit $v) => [
                'kind' => 'visit',
                'collector_id' => $v->collector_id,
                'lat' => $v->latitude !== null ? (float) $v->latitude : null,
                'lng' => $v->longitude !== null ? (float) $v->longitude : null,
                'at' => $v->visited_at,
                'title' => $v->loan->customer->full_name,
                'detail' => $v->result->label().($v->promise_date ? ' · '.$v->promise_date->format('d/m') : ''),
                'far' => $v->distance_meters !== null && $v->distance_meters > $geofence,
                'distance' => $v->distance_meters,
                'loan_code' => $v->loan->code,
            ]))->sortByDesc('at')->values(),
            'geofence' => $geofence,
            'googleMapsKey' => config('services.google_maps.key'),
        ]);
    }
}
