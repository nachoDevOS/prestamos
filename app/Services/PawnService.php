<?php

namespace App\Services;

use App\Enums\CashMovementType;
use App\Enums\InventoryStatus;
use App\Enums\PawnCategoryKind;
use App\Enums\PawnItemStatus;
use App\Enums\PawnPaymentType;
use App\Enums\PawnStatus;
use App\Models\CashRegister;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Pawn;
use App\Models\PawnCategory;
use App\Models\PawnItem;
use App\Models\PawnPayment;
use App\Models\Sequence;
use App\Models\Setting;
use App\Support\Money;
use App\Support\PaymentSplit;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * EMPEÑOS
 *
 *   Interés: mensual, sobre el capital pendiente. Todo mes empezado se cobra entero (como en una casa de empeño).
 *   interest_paid_until: hasta qué fecha está pagado el interés. Al desembolsar es la fecha del desembolso.
 *   Fecha límite: desembolso + plazo. Cada pago de interés la extiende hasta un mes después de lo pagado.
 *   Vencido: pasó la fecha límite + días de gracia → se puede adjudicar (las prendas pasan al inventario).
 */
class PawnService
{
    public function __construct(private CashRegisterService $cash, private PawnInterestSchedule $schedule) {}

    /**
     * Tasación sugerida de una joya: gramos × precio del oro según quilataje (Configuración).
     */
    public static function goldValueCents(float $grams, int $karat): int
    {
        $prices = Setting::get('gold_prices');

        return (int) round($grams * Money::cents($prices[(string) $karat] ?? 0));
    }

    /**
     * Recibe las prendas y entrega el dinero.
     *
     * @param  list<array{pawn_category_id: int, description: string, quantity?: int, weight_grams?: ?float, karat?: ?int, silver_purity?: ?int, features?: array<string, string>, appraised_value: float|string, loan_amount?: float|string|null, photo?: string|Closure|null}>  $items  loan_amount: lo prestado por la prenda; si todas lo traen, el préstamo es su suma
     * @param  array{principal: float|string, term_months: int, disbursed_at?: ?string, storage_location?: ?string, notes?: ?string}  $data  disbursed_at: fecha del préstamo (desde ella corre el interés); vacía = hoy
     */
    public function create(Customer $customer, array $items, array $data, CashRegister $register): Pawn
    {
        $categories = PawnCategory::whereIn('id', array_column($items, 'pawn_category_id'))->get()->keyBy('id');
        $appraised = array_sum(array_map(fn (array $item) => Money::cents($item['appraised_value']), $items));
        $byItem = collect($items)->every(fn (array $item) => filled($item['loan_amount'] ?? null));

        // Con monto por prenda, el préstamo es su suma y cada prenda no puede pasar de su avalúo
        if ($byItem) {
            foreach ($items as $index => $item) {
                $loan = Money::cents($item['loan_amount']);
                if ($loan <= 0 || $loan > Money::cents($item['appraised_value'])) {
                    throw ValidationException::withMessages(["items.{$index}.loan_amount" => 'Lo prestado por la prenda debe ser mayor a 0 y no pasar de su avalúo.']);
                }
            }
        }
        $principal = $byItem ? array_sum(array_map(fn (array $item) => Money::cents($item['loan_amount']), $items)) : Money::cents($data['principal']);

        if ($byItem && isset($data['principal']) && $principal !== Money::cents($data['principal'])) {
            throw ValidationException::withMessages(['principal' => 'El monto a entregar debe coincidir con la suma de lo prestado por cada prenda.']);
        }

        // El % de la categoría (loan_to_value) es solo lo recomendado: el tope es el avalúo
        if ($principal <= 0 || $principal > $appraised) {
            throw ValidationException::withMessages(['principal' => 'No se puede prestar más que el avalúo ('.Money::format($appraised).').']);
        }

        $rate = $this->blendedRate($items, $categories, $byItem);
        // Días de gracia: con prendas de varias categorías se da el más largo
        $graceDays = $categories->max('grace_days');
        // Fecha del préstamo: puede ser anterior a hoy (empeño que se registra tarde). El efectivo sale de la caja hoy
        $loanDate = CarbonImmutable::parse($data['disbursed_at'] ?? 'today')->startOfDay();

        return DB::transaction(function () use ($customer, $items, $data, $register, $categories, $principal, $appraised, $rate, $graceDays, $loanDate, $byItem) {
            $register = CashRegister::lockForUpdate()->findOrFail($register->id);
            $pawn = Pawn::create([
                'number' => Sequence::next('pawn', 'EM'),
                'customer_id' => $customer->id,
                'status' => PawnStatus::Active,
                'appraised_total' => Money::amount($appraised),
                'principal' => Money::amount($principal),
                'principal_balance' => Money::amount($principal),
                'monthly_interest_rate' => $rate,
                'term_months' => (int) $data['term_months'],
                'grace_days' => $graceDays,
                'disbursed_at' => $loanDate,
                'due_date' => $loanDate->addMonthsNoOverflow((int) $data['term_months']),
                'interest_paid_until' => $loanDate,
                'storage_location' => $data['storage_location'] ?? null,
                'notes' => $data['notes'] ?? null,
                'disbursement_cash_register_id' => $register->id,
            ]);

            $this->cash->record($register, CashMovementType::PawnDisbursement, $principal, "Empeño {$pawn->number} · {$customer->full_name}", $pawn);

            foreach ($items as $item) {
                $kind = $categories[$item['pawn_category_id']]->kind;
                $pawn->items()->create([
                    'pawn_category_id' => $item['pawn_category_id'],
                    'description' => $item['description'],
                    'quantity' => $item['quantity'] ?? 1,
                    'weight_grams' => $kind->isPreciousMetal() ? ($item['weight_grams'] ?? null) : null,
                    'karat' => $kind === PawnCategoryKind::Jewelry ? ($item['karat'] ?? null) : null,
                    'silver_purity' => $kind === PawnCategoryKind::Silver ? ($item['silver_purity'] ?? null) : null,
                    'features' => array_filter($item['features'] ?? [], fn ($value) => filled($value)) ?: null,
                    'appraised_value' => Money::amount(Money::cents($item['appraised_value'])),
                    'loan_amount' => $byItem ? Money::amount(Money::cents($item['loan_amount'])) : null,
                    // % de la categoría al momento del empeño: si después cambia la categoría, esta prenda no cambia
                    'monthly_interest_rate' => $categories[$item['pawn_category_id']]->monthly_interest_rate,
                    'photo' => value($item['photo'] ?? null),
                    'status' => PawnItemStatus::InCustody,
                ]);
            }

            $this->schedule->generate($pawn);

            return $pawn;
        });
    }

    /**
     * Estado de cuenta a una fecha: meses de interés que debe, cuánto es, si está vencido y cuánto cuesta rescatarlo.
     *
     * @return array{months_due: int, monthly_interest: string, interest_due: string, redemption_months: int, redemption_amount: string, is_expired: bool, days_overdue: int, forfeitable_on: string}
     */
    public function statement(Pawn $pawn, ?CarbonImmutable $date = null): array
    {
        $date ??= CarbonImmutable::today();
        $monthly = $this->monthlyInterestCents($pawn);
        $monthsDue = $pawn->status === PawnStatus::Active ? $this->monthsDue($pawn, $date) : 0;
        $dueDate = CarbonImmutable::parse($pawn->due_date);
        $forfeitableOn = $dueDate->addDays($pawn->grace_days + 1);
        $redemptionMonths = max($monthsDue, $this->minimumMonths($pawn));

        return [
            'months_due' => $monthsDue,
            'monthly_interest' => Money::amount($monthly),
            'interest_due' => Money::amount($monthly * $monthsDue),
            'redemption_months' => $redemptionMonths,
            'redemption_amount' => Money::amount($monthly * $redemptionMonths + Money::cents($pawn->principal_balance)),
            'is_expired' => $pawn->status === PawnStatus::Active && $date->greaterThanOrEqualTo($forfeitableOn),
            'days_overdue' => $pawn->status === PawnStatus::Active && $date->greaterThan($dueDate) ? (int) $dueDate->diffInDays($date) : 0,
            'forfeitable_on' => $forfeitableOn->toDateString(),
        ];
    }

    /**
     * Pago: N meses de interés y, opcionalmente, capital. Si el capital cubre todo el saldo, es un RESCATE.
     * Para pagar capital el interés debe quedar al día.
     *
     * @param  array{method?: ?string, cash_amount?: float|string|null, qr_amount?: float|string|null}  $paymentMethod  efectivo, QR o mixto (sin datos, efectivo)
     */
    public function pay(Pawn $pawn, int $months, int $principalCents, CashRegister $register, ?string $notes = null, array $paymentMethod = []): PawnPayment
    {
        return DB::transaction(function () use ($pawn, $months, $principalCents, $register, $notes, $paymentMethod) {
            $pawn = Pawn::lockForUpdate()->findOrFail($pawn->id);
            if ($pawn->status !== PawnStatus::Active) {
                throw ValidationException::withMessages(['pawn' => "El empeño está {$pawn->status->label()}."]);
            }

            $today = CarbonImmutable::today();
            $balance = Money::cents($pawn->principal_balance);
            $monthsDue = $this->monthsDue($pawn, $today);
            $isRedemption = $principalCents > 0 && $principalCents >= $balance;
            $required = $isRedemption ? max($monthsDue, $this->minimumMonths($pawn)) : $monthsDue;

            if ($principalCents > $balance) {
                throw ValidationException::withMessages(['principal_amount' => 'El capital pendiente es '.Money::format($balance).'.']);
            }
            if ($principalCents > 0 && $months < $required) {
                throw ValidationException::withMessages(['months' => "Para pagar capital primero debe ponerse al día: {$required} ".($required === 1 ? 'mes' : 'meses').' de interés.']);
            }
            if ($months === 0 && $principalCents === 0) {
                throw ValidationException::withMessages(['months' => 'Indica los meses de interés o el capital a pagar.']);
            }

            $through = $this->schedule->covered($pawn) + $months;
            $this->schedule->generate($pawn, $through);
            $periods = $pawn->interests()->whereNull('pawn_payment_id')->where('period_number', '<=', $through)->get();
            if ($periods->count() !== $months) {
                throw ValidationException::withMessages(['months' => 'Revisa los períodos pendientes del empeño.']);
            }
            $interest = $periods->sum(fn ($period) => Money::cents($period->interest_amount));
            $split = PaymentSplit::resolve($paymentMethod, $interest + $principalCents);
            $paidUntil = $this->schedule->cutoff($pawn, $through);
            $type = $isRedemption ? PawnPaymentType::Redemption : ($principalCents > 0 ? PawnPaymentType::Amortization : PawnPaymentType::Interest);

            $payment = $pawn->payments()->create([
                'number' => Sequence::next('pawn_payment', 'PE'),
                'cash_register_id' => $register->id,
                'type' => $type,
                'months_paid' => $months,
                'interest_amount' => Money::amount($interest),
                'principal_amount' => Money::amount($principalCents),
                'amount' => Money::amount($interest + $principalCents),
                ...$split->attributesForRecord(),
                'interest_paid_until' => $paidUntil,
                'paid_at' => now(),
                'notes' => $notes,
            ]);

            foreach ($periods as $period) {
                $period->update(['pawn_payment_id' => $payment->id]);
            }

            $pawn->update([
                'interest_paid_until' => $paidUntil,
                'principal_balance' => Money::amount($balance - $principalCents),
                // Pagar interés renueva: la fecha límite queda un mes después de lo pagado
                'due_date' => max(CarbonImmutable::parse($pawn->due_date), $this->schedule->cutoff($pawn, $through + 1)),
                'status' => $isRedemption ? PawnStatus::Redeemed : PawnStatus::Active,
                'redeemed_at' => $isRedemption ? now() : null,
            ]);

            if ($isRedemption) {
                $pawn->items()->each(fn (PawnItem $item) => $item->update(['status' => PawnItemStatus::Returned]));
            }

            $this->cash->recordPayment($register, CashMovementType::PawnPayment, $split, "{$type->label()} {$payment->number} · {$pawn->number}", $payment);

            return $payment;
        });
    }

    /**
     * Adjudica un empeño vencido: las prendas pasan al inventario de venta.
     * Costo de cada prenda = su parte del capital pendiente (según su avalúo). Precio de venta sugerido = su avalúo.
     */
    public function forfeit(Pawn $pawn): Pawn
    {
        return DB::transaction(function () use ($pawn) {
            $pawn = Pawn::lockForUpdate()->findOrFail($pawn->id);
            $this->schedule->generate($pawn);
            if (! $this->statement($pawn)['is_expired']) {
                throw ValidationException::withMessages(['pawn' => 'Solo se adjudica un empeño vencido y con los días de gracia cumplidos.']);
            }

            $items = $pawn->items()->with('category')->get();
            $balance = Money::cents($pawn->principal_balance);
            $appraised = max(1, $items->sum(fn (PawnItem $item) => Money::cents($item->appraised_value)));
            $assigned = 0;

            foreach ($items->values() as $index => $item) {
                $cost = $index === $items->count() - 1
                    ? $balance - $assigned
                    : (int) floor($balance * Money::cents($item->appraised_value) / $appraised);
                $assigned += $cost;

                InventoryItem::create([
                    'number' => Sequence::next('inventory', 'IN'),
                    'pawn_item_id' => $item->id,
                    'pawn_category_id' => $item->pawn_category_id,
                    'name' => $item->description,
                    'description' => collect($item->features ?? [])->map(fn ($value, $key) => "{$key}: {$value}")
                        ->when($item->weight_grams, fn ($lines) => $lines->prepend("{$item->weight_grams} g · ".($item->silver_purity ? "plata {$item->silver_purity}" : "{$item->karat}K")))
                        ->implode(' · ') ?: null,
                    'cost' => Money::amount($cost),
                    'sale_price' => $item->appraised_value,
                    'photo' => $item->photo,
                    'status' => InventoryStatus::Available,
                ]);

                $item->update(['status' => PawnItemStatus::Forfeited]);
            }

            $pawn->update(['status' => PawnStatus::Forfeited, 'forfeited_at' => now()]);

            return $pawn;
        });
    }

    /**
     * Interés mensual del empeño: cada prenda paga el % de su categoría sobre lo que se prestó por ella.
     * Se guarda como un solo % ponderado (4 decimales): 300 al 10 % + 512 al 8 % → 8,7389 % de 812 = 70,96 al mes.
     * Sin monto por prenda (datos antiguos) se pondera por el avalúo.
     *
     * @param  list<array<string, mixed>>  $items
     * @param  Collection<int, PawnCategory>  $categories
     */
    private function blendedRate(array $items, $categories, bool $byItem): float
    {
        $weights = array_map(fn (array $item) => Money::cents($byItem ? $item['loan_amount'] : $item['appraised_value']), $items);
        $total = max(1, array_sum($weights));
        $weighted = 0;
        foreach ($items as $index => $item) {
            $weighted += $weights[$index] * (float) $categories[$item['pawn_category_id']]->monthly_interest_rate;
        }

        return round($weighted / $total, 4);
    }

    public function monthlyInterestCents(Pawn $pawn): int
    {
        return $this->schedule->monthlyCents($pawn);
    }

    /** Meses empezados desde lo pagado hasta la fecha: del 08/12 al 10/12 → 1; al 08/01 → 1; al 09/01 → 2. */
    public function monthsDue(Pawn $pawn, CarbonImmutable $date): int
    {
        return max(0, $this->schedule->started($pawn, $date) - $this->schedule->covered($pawn));
    }

    private function minimumMonths(Pawn $pawn): int
    {
        return $this->schedule->covered($pawn) === 0 ? 1 : 0;
    }
}
