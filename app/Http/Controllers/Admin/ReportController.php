<?php

namespace App\Http\Controllers\Admin;

use App\Enums\CashMovementType;
use App\Enums\PawnStatus;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Models\CashMovement;
use App\Models\CollectionVisit;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Pawn;
use App\Models\PawnPayment;
use App\Models\Setting;
use App\Services\PawnService;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * REPORTES. Todos devuelven la misma forma: resumen (tarjetas) + columnas + filas.
 * React los dibuja con una sola pantalla (pages/admin/reports/index.tsx) y se exportan a CSV (Excel) igual.
 * Para agregar un reporte: súmalo a REPORTS y crea su método.
 * Permisos: reportes.ver · reportes.exportar
 */
class ReportController extends Controller
{
    /** Clave => [título, descripción, ¿usa rango de fechas?] */
    private const REPORTS = [
        'portfolio' => ['Cartera por ruta', 'Préstamos vigentes, saldo y mora de cada ruta.', false],
        'delinquency' => ['Mora', 'Préstamos con cuotas vencidas, ordenados por días de atraso.', false],
        'collections' => ['Cobranza por cobrador', 'Cobros, visitas y cobros lejos del cliente en el rango de fechas.', true],
        'disbursements' => ['Colocación', 'Préstamos desembolsados en el rango de fechas.', true],
        'pawns' => ['Empeños vigentes', 'Capital en prendas, interés pendiente y vencimientos.', false],
        'cash' => ['Flujo de caja', 'Entradas y salidas de todas las cajas por tipo de movimiento.', true],
    ];

    public function index(Request $request): Response
    {
        [$key, $from, $to] = $this->params($request);

        return Inertia::render('admin/reports/index', [
            'reports' => collect(self::REPORTS)->map(fn (array $r, string $k) => ['id' => $k, 'name' => $r[0], 'description' => $r[1], 'ranged' => $r[2]])->values(),
            'current' => $key,
            'filters' => ['report' => $key, 'from' => $from->toDateString(), 'to' => $to->toDateString()],
            'data' => $this->{$key}($from, $to),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        [$key, $from, $to] = $this->params($request);
        $data = $this->{$key}($from, $to);
        $name = str(self::REPORTS[$key][0])->slug().'-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($data) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM: Excel abre bien los acentos
            fputcsv($out, array_column($data['columns'], 'label'), ';');
            foreach ($data['rows'] as $row) {
                fputcsv($out, array_map(fn (array $column) => is_array($row[$column['key']] ?? null) ? ($row[$column['key']]['text'] ?? '') : ($row[$column['key']] ?? ''), $data['columns']), ';');
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * @return array{0: string, 1: CarbonImmutable, 2: CarbonImmutable}
     */
    private function params(Request $request): array
    {
        $key = array_key_exists($request->input('report'), self::REPORTS) ? $request->input('report') : 'portfolio';
        $from = rescue(fn () => CarbonImmutable::parse($request->input('from')), CarbonImmutable::today()->startOfMonth(), false);
        $to = rescue(fn () => CarbonImmutable::parse($request->input('to')), CarbonImmutable::today(), false);

        return [$key, $from->startOfDay(), $to->endOfDay()];
    }

    /**
     * @return array{summary: list<array{label: string, value: string, tone?: string}>, columns: list<array{key: string, label: string, format?: string}>, rows: Collection<int, array<string, mixed>>}
     */
    private function portfolio(): array
    {
        $loans = Loan::active()->with('route:id,name')
            ->withSum(['installments as overdue_amount' => fn (Builder $q) => $q->overdue()], 'amount')
            ->withSum(['installments as overdue_paid' => fn (Builder $q) => $q->overdue()], 'paid_amount')
            ->get();

        $rows = $loans->groupBy(fn (Loan $loan) => $loan->route?->name ?? 'Sin ruta')->map(function (Collection $group, string $route) {
            $balance = $group->sum(fn (Loan $l) => $l->balanceCents());
            $atRisk = $group->filter(fn (Loan $l) => Money::cents($l->overdue_amount) > Money::cents($l->overdue_paid))->sum(fn (Loan $l) => $l->balanceCents());

            return [
                'route' => $route,
                'loans' => $group->count(),
                'principal' => Money::amount($group->sum(fn (Loan $l) => Money::cents($l->principal))),
                'balance' => Money::amount($balance),
                'overdue_loans' => $group->filter(fn (Loan $l) => Money::cents($l->overdue_amount) > Money::cents($l->overdue_paid))->count(),
                'overdue' => Money::amount($group->sum(fn (Loan $l) => Money::cents($l->overdue_amount) - Money::cents($l->overdue_paid))),
                'par' => $balance > 0 ? round($atRisk * 100 / $balance, 1) : 0,
            ];
        })->sortByDesc('balance')->values();

        $balance = $loans->sum(fn (Loan $l) => $l->balanceCents());
        $atRisk = $loans->filter(fn (Loan $l) => Money::cents($l->overdue_amount) > Money::cents($l->overdue_paid))->sum(fn (Loan $l) => $l->balanceCents());

        return [
            'summary' => [
                ['label' => 'Préstamos vigentes', 'value' => (string) $loans->count()],
                ['label' => 'Saldo de cartera', 'value' => Money::format($balance)],
                ['label' => 'Cartera en riesgo', 'value' => Money::format($atRisk), 'tone' => 'amber'],
                ['label' => '% en mora (PAR)', 'value' => ($balance > 0 ? round($atRisk * 100 / $balance, 1) : 0).' %', 'tone' => 'red'],
            ],
            'columns' => [
                ['key' => 'route', 'label' => 'Ruta'],
                ['key' => 'loans', 'label' => 'Préstamos', 'format' => 'number'],
                ['key' => 'principal', 'label' => 'Capital', 'format' => 'money'],
                ['key' => 'balance', 'label' => 'Saldo', 'format' => 'money'],
                ['key' => 'overdue_loans', 'label' => 'En mora', 'format' => 'number'],
                ['key' => 'overdue', 'label' => 'Cuotas vencidas', 'format' => 'money'],
                ['key' => 'par', 'label' => '% en mora', 'format' => 'percent'],
            ],
            'rows' => $rows,
        ];
    }

    private function delinquency(): array
    {
        $loans = Loan::overdue()->with(['customer', 'route.collector:id,name'])
            ->withMin(['installments as oldest_overdue' => fn (Builder $q) => $q->overdue()], 'due_date')
            ->withCount(['installments as overdue_count' => fn (Builder $q) => $q->overdue()])
            ->withSum(['installments as overdue_amount' => fn (Builder $q) => $q->overdue()], 'amount')
            ->withSum(['installments as overdue_paid' => fn (Builder $q) => $q->overdue()], 'paid_amount')
            ->withSum('installments as late_fee', 'late_fee')
            ->withSum('installments as late_fee_paid_sum', 'late_fee_paid')
            ->get()
            ->map(fn (Loan $loan) => [
                'loan' => ['text' => $loan->number, 'href' => route('admin.loans.show', $loan)],
                'customer' => $loan->customer->full_name,
                'phone' => $loan->customer->full_phone,
                'route' => $loan->route?->name,
                'collector' => $loan->route?->collector?->name,
                'days' => (int) CarbonImmutable::parse($loan->oldest_overdue)->diffInDays(today()),
                'installments' => $loan->overdue_count,
                'overdue' => Money::amount(Money::cents($loan->overdue_amount) - Money::cents($loan->overdue_paid)),
                'late_fee' => Money::amount(Money::cents($loan->late_fee) - Money::cents($loan->late_fee_paid_sum)),
                'balance' => Money::amount($loan->balanceCents()),
            ])->sortByDesc('days')->values();

        $bucket = fn (int $min, int $max) => $loans->filter(fn (array $r) => $r['days'] >= $min && $r['days'] <= $max)->count();

        return [
            'summary' => [
                ['label' => '1 a 7 días', 'value' => (string) $bucket(1, 7), 'tone' => 'amber'],
                ['label' => '8 a 15 días', 'value' => (string) $bucket(8, 15), 'tone' => 'amber'],
                ['label' => '16 a 30 días', 'value' => (string) $bucket(16, 30), 'tone' => 'red'],
                ['label' => 'Más de 30 días', 'value' => (string) $bucket(31, PHP_INT_MAX), 'tone' => 'red'],
            ],
            'columns' => [
                ['key' => 'loan', 'label' => 'Préstamo', 'format' => 'link'],
                ['key' => 'customer', 'label' => 'Cliente'],
                ['key' => 'phone', 'label' => 'Teléfono'],
                ['key' => 'route', 'label' => 'Ruta'],
                ['key' => 'collector', 'label' => 'Cobrador'],
                ['key' => 'days', 'label' => 'Días de atraso', 'format' => 'number'],
                ['key' => 'installments', 'label' => 'Cuotas vencidas', 'format' => 'number'],
                ['key' => 'overdue', 'label' => 'Monto vencido', 'format' => 'money'],
                ['key' => 'late_fee', 'label' => 'Mora', 'format' => 'money'],
                ['key' => 'balance', 'label' => 'Saldo total', 'format' => 'money'],
            ],
            'rows' => $loans,
        ];
    }

    private function collections(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $geofence = (int) Setting::get('geofence_meters');
        $payments = LoanPayment::valid()->with('collector:id,name')->whereBetween('paid_at', [$from, $to])->get();
        $visits = CollectionVisit::whereBetween('visited_at', [$from, $to])->where('result', '!=', 'paid')->get()->groupBy('collector_id');

        $rows = $payments->groupBy('collector_id')->map(fn (Collection $group) => [
            'collector' => $group->first()->collector?->name,
            'payments' => $group->count(),
            'office' => Money::amount($group->where('channel', LoanPayment::CHANNEL_OFFICE)->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
            'field' => Money::amount($group->where('channel', LoanPayment::CHANNEL_FIELD)->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
            'late_fees' => Money::amount($group->sum(fn (LoanPayment $p) => Money::cents($p->applied_late_fees))),
            'total' => Money::amount($group->sum(fn (LoanPayment $p) => Money::cents($p->amount))),
            'visits' => $visits->get($group->first()->collector_id)?->count() ?? 0,
            'far' => $group->filter(fn (LoanPayment $p) => $p->distance_meters !== null && $p->distance_meters > $geofence)->count(),
        ])->sortByDesc('total')->values();

        return [
            'summary' => [
                ['label' => 'Cobrado', 'value' => Money::format($payments->sum(fn (LoanPayment $p) => Money::cents($p->amount))), 'tone' => 'green'],
                ['label' => 'Cobros', 'value' => (string) $payments->count()],
                ['label' => 'Mora cobrada', 'value' => Money::format($payments->sum(fn (LoanPayment $p) => Money::cents($p->applied_late_fees)))],
                ['label' => "Cobros a más de {$geofence} m", 'value' => (string) $rows->sum('far'), 'tone' => 'amber'],
            ],
            'columns' => [
                ['key' => 'collector', 'label' => 'Cobrador / cajero'],
                ['key' => 'payments', 'label' => 'Cobros', 'format' => 'number'],
                ['key' => 'office', 'label' => 'En oficina', 'format' => 'money'],
                ['key' => 'field', 'label' => 'En la calle', 'format' => 'money'],
                ['key' => 'late_fees', 'label' => 'Mora', 'format' => 'money'],
                ['key' => 'total', 'label' => 'Total', 'format' => 'money'],
                ['key' => 'visits', 'label' => 'Visitas sin pago', 'format' => 'number'],
                ['key' => 'far', 'label' => 'Lejos del cliente', 'format' => 'number'],
            ],
            'rows' => $rows,
        ];
    }

    private function disbursements(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $loans = Loan::with(['customer', 'product:id,name', 'route:id,name', 'disbursedBy:id,name'])
            ->whereBetween('disbursed_at', [$from, $to])->latest('disbursed_at')->get();

        return [
            'summary' => [
                ['label' => 'Préstamos', 'value' => (string) $loans->count()],
                ['label' => 'Capital colocado', 'value' => Money::format($loans->sum(fn (Loan $l) => Money::cents($l->principal))), 'tone' => 'blue'],
                ['label' => 'Interés a ganar', 'value' => Money::format($loans->sum(fn (Loan $l) => Money::cents($l->interest_amount))), 'tone' => 'green'],
                ['label' => 'Renovaciones', 'value' => (string) $loans->whereNotNull('previous_loan_id')->count()],
            ],
            'columns' => [
                ['key' => 'date', 'label' => 'Fecha', 'format' => 'date'],
                ['key' => 'loan', 'label' => 'Préstamo', 'format' => 'link'],
                ['key' => 'customer', 'label' => 'Cliente'],
                ['key' => 'product', 'label' => 'Tipo'],
                ['key' => 'route', 'label' => 'Ruta'],
                ['key' => 'principal', 'label' => 'Capital', 'format' => 'money'],
                ['key' => 'interest', 'label' => 'Interés', 'format' => 'money'],
                ['key' => 'status', 'label' => 'Estado'],
                ['key' => 'by', 'label' => 'Desembolsó'],
            ],
            'rows' => $loans->map(fn (Loan $loan) => [
                'date' => $loan->disbursed_at->toDateString(),
                'loan' => ['text' => $loan->number, 'href' => route('admin.loans.show', $loan)],
                'customer' => $loan->customer->full_name,
                'product' => $loan->product?->name,
                'route' => $loan->route?->name,
                'principal' => $loan->principal,
                'interest' => $loan->interest_amount,
                'status' => $loan->status->label(),
                'by' => $loan->disbursedBy?->name,
            ]),
        ];
    }

    private function pawns(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $pawns = Pawn::where('status', PawnStatus::Active)->with([
            'interests' => fn ($query) => $query->whereNull('pawn_payment_id'),
            'customer', 'items.category:id,name',
        ])->orderBy('due_date')->get();
        $service = app(PawnService::class);
        $rows = $pawns->map(function (Pawn $pawn) use ($service) {
            $statement = $service->statement($pawn);

            return [
                'pawn' => ['text' => $pawn->number, 'href' => route('admin.pawns.show', $pawn)],
                'customer' => $pawn->customer->full_name,
                'items' => $pawn->items->pluck('description')->implode(', '),
                'appraised' => $pawn->appraised_total,
                'balance' => $pawn->principal_balance,
                'interest_due' => $statement['interest_due'],
                'due_date' => $pawn->due_date->toDateString(),
                'state' => $statement['is_expired'] ? 'Para inventario' : ($statement['days_overdue'] > 0 ? "Vencido hace {$statement['days_overdue']} días" : 'Al día'),
            ];
        });

        return [
            'summary' => [
                ['label' => 'Empeños vigentes', 'value' => (string) $pawns->count()],
                ['label' => 'Capital prestado', 'value' => Money::format($pawns->sum(fn (Pawn $p) => Money::cents($p->principal_balance))), 'tone' => 'blue'],
                ['label' => 'Interés cobrado (rango)', 'value' => Money::format(Money::cents(PawnPayment::whereBetween('paid_at', [$from, $to])->sum('interest_amount'))), 'tone' => 'green'],
                ['label' => 'Para inventario', 'value' => (string) Pawn::expired()->count(), 'tone' => 'red'],
            ],
            'columns' => [
                ['key' => 'pawn', 'label' => 'Empeño', 'format' => 'link'],
                ['key' => 'customer', 'label' => 'Cliente'],
                ['key' => 'items', 'label' => 'Prendas'],
                ['key' => 'appraised', 'label' => 'Avalúo', 'format' => 'money'],
                ['key' => 'balance', 'label' => 'Capital', 'format' => 'money'],
                ['key' => 'interest_due', 'label' => 'Interés pendiente', 'format' => 'money'],
                ['key' => 'due_date', 'label' => 'Fecha límite', 'format' => 'date'],
                ['key' => 'state', 'label' => 'Situación'],
            ],
            'rows' => $rows,
        ];
    }

    private function cash(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $all = CashMovement::whereBetween('occurred_at', [$from, $to])->get();
        // Entradas, salidas y neto: solo efectivo (lo que hay en las cajas). Lo cobrado por QR se muestra aparte
        $movements = $all->filter(fn (CashMovement $m) => $m->method === PaymentMethod::Cash);
        $in = $movements->where('direction', 'in')->sum(fn (CashMovement $m) => Money::cents($m->amount));
        $out = $movements->where('direction', 'out')->sum(fn (CashMovement $m) => Money::cents($m->amount));
        $qr = $all->filter(fn (CashMovement $m) => $m->method === PaymentMethod::Qr)
            ->sum(fn (CashMovement $m) => ($m->direction === 'in' ? 1 : -1) * Money::cents($m->amount));

        $rows = $all->groupBy(fn (CashMovement $m) => $m->type->value.'|'.($m->category ?? '').'|'.$m->method->value)->map(function (Collection $group) {
            $type = $group->first()->type;

            return [
                'type' => $type->label(),
                'category' => $group->first()->category,
                'method' => $group->first()->method->label(),
                'direction' => $type->direction() === 'in' ? 'Entrada' : 'Salida',
                'count' => $group->count(),
                'total' => Money::amount($group->sum(fn (CashMovement $m) => Money::cents($m->amount))),
            ];
        })->sortBy([['direction', 'asc'], ['total', 'desc']])->values();

        return [
            'summary' => [
                ['label' => 'Entradas (efectivo)', 'value' => Money::format($in), 'tone' => 'green'],
                ['label' => 'Salidas (efectivo)', 'value' => Money::format($out), 'tone' => 'red'],
                ['label' => 'Neto', 'value' => Money::format($in - $out)],
                ['label' => 'Cobrado por QR', 'value' => Money::format($qr)],
                ['label' => 'Gastos operativos', 'value' => Money::format($movements->where('type', CashMovementType::Expense)->sum(fn (CashMovement $m) => Money::cents($m->amount))), 'tone' => 'amber'],
            ],
            'columns' => [
                ['key' => 'direction', 'label' => 'Tipo'],
                ['key' => 'type', 'label' => 'Movimiento'],
                ['key' => 'category', 'label' => 'Categoría'],
                ['key' => 'method', 'label' => 'Forma de pago'],
                ['key' => 'count', 'label' => 'Cantidad', 'format' => 'number'],
                ['key' => 'total', 'label' => 'Total', 'format' => 'money'],
            ],
            'rows' => $rows,
        ];
    }
}
