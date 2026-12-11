<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LoanStatus;
use App\Enums\PawnStatus;
use App\Http\Controllers\Controller;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Pawn;
use App\Models\PawnPayment;
use App\Services\CashRegisterService;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * DASHBOARD: estado del negocio de un vistazo. Cartera, cobranza, mora, empeños y la caja del usuario.
 * Cada bloque llega como "prop" a resources/js/pages/admin/dashboard.tsx
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request, CashRegisterService $cash): Response
    {
        $today = CarbonImmutable::today();
        $active = Loan::active();
        $balance = Money::cents((clone $active)->sum('total_amount')) - Money::cents((clone $active)->sum('paid_amount'));

        $atRisk = Loan::overdue()->get(['id', 'total_amount', 'paid_amount'])->sum(fn (Loan $l) => $l->balanceCents());
        $collectedToday = Money::cents(LoanPayment::valid()->whereDate('paid_at', $today)->sum('amount'))
            + Money::cents(PawnPayment::whereDate('paid_at', $today)->sum('amount'));
        $placedMonth = Money::cents(Loan::where('disbursed_at', '>=', $today->startOfMonth())->sum('principal'))
            + Money::cents(Pawn::where('disbursed_at', '>=', $today->startOfMonth())->sum('principal'));

        // Cobranza de los últimos 14 días (préstamos + empeños), sumada en PHP para funcionar igual en SQLite y MySQL
        $since = $today->subDays(13);
        $byDay = LoanPayment::valid()->where('paid_at', '>=', $since)->get(['paid_at', 'amount'])
            ->concat(PawnPayment::where('paid_at', '>=', $since)->get(['paid_at', 'amount']))
            ->groupBy(fn ($p) => $p->paid_at->toDateString())
            ->map(fn ($group) => $group->sum(fn ($p) => Money::cents($p->amount)));

        $daily = collect(range(13, 0))->map(function (int $ago) use ($today, $byDay) {
            $day = $today->subDays($ago);

            return [
                'label' => $day->locale('es')->isoFormat('dd D'),
                'date' => $day->toDateString(),
                'total' => round(($byDay[$day->toDateString()] ?? 0) / 100, 2),
            ];
        })->values();

        $register = $cash->openFor($request->user());

        return Inertia::render('admin/dashboard', [
            'stats' => [
                'portfolio' => Money::amount($balance),
                'active_loans' => (clone $active)->count(),
                'collected_today' => Money::amount($collectedToday),
                'placed_month' => Money::amount($placedMonth),
                'par' => $balance > 0 ? round($atRisk * 100 / $balance, 1) : 0,
                'overdue_loans' => Loan::overdue()->count(),
                'pawn_capital' => Money::amount(Money::cents(Pawn::where('status', PawnStatus::Active)->sum('principal_balance'))),
                'active_pawns' => Pawn::where('status', PawnStatus::Active)->count(),
            ],
            'daily' => $daily,
            'pending' => Loan::with('customer')->whereIn('status', [LoanStatus::Requested, LoanStatus::Approved])->latest('id')->limit(6)->get()
                ->map(fn (Loan $loan) => [
                    'code' => $loan->code,
                    'number' => $loan->number,
                    'customer' => $loan->customer->full_name,
                    'principal' => $loan->principal,
                    'status_label' => $loan->status->label(),
                    'status_tone' => $loan->status->tone(),
                ]),
            'overdue' => Loan::overdue()->with(['customer', 'route:id,name,color'])
                ->withMin(['installments as oldest_overdue' => fn (Builder $q) => $q->overdue()], 'due_date')
                ->orderBy('oldest_overdue')->limit(6)->get()
                ->map(fn (Loan $loan) => [
                    'code' => $loan->code,
                    'number' => $loan->number,
                    'customer' => $loan->customer->full_name,
                    'route' => $loan->route?->only(['name', 'color']),
                    'days_late' => (int) CarbonImmutable::parse($loan->oldest_overdue)->diffInDays($today),
                    'balance' => Money::amount($loan->balanceCents()),
                ]),
            'pawnsDue' => Pawn::with('customer')->where('status', PawnStatus::Active)->whereDate('due_date', '<=', $today->addDays(7))
                ->orderBy('due_date')->limit(6)->get()
                ->map(fn (Pawn $pawn) => [
                    'code' => $pawn->code,
                    'number' => $pawn->number,
                    'customer' => $pawn->customer->full_name,
                    'due_date' => $pawn->due_date->toDateString(),
                    'principal_balance' => $pawn->principal_balance,
                ]),
            'cashRegister' => $register ? [
                'code' => $register->code,
                'number' => $register->number,
                'balance' => Money::amount($register->balanceCents()),
                'opened_at' => $register->opened_at,
            ] : null,
        ]);
    }
}
