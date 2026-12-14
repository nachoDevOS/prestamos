<?php

namespace Database\Seeders;

use App\Enums\AddressType;
use App\Enums\LateFeeType;
use App\Enums\PaymentFrequency;
use App\Enums\PaymentMethod;
use App\Enums\VisitResult;
use App\Models\CollectionRoute;
use App\Models\CollectorLocation;
use App\Models\Customer;
use App\Models\Holiday;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\LoanProduct;
use App\Models\PawnCategory;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Services\LoanService;
use App\Services\PawnService;
use App\Services\SettlementService;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;

/**
 * DATOS DE DEMOSTRACIÓN del negocio: productos, categorías de prenda, rutas con cobradores,
 * préstamos con historial de pagos (algunos en mora), empeños (uno vencido) y recorridos GPS.
 * No crea nada si ya hay préstamos: se puede correr varias veces.
 *
 * Usuarios: cajero@admin.com y cobrador1@admin.com … cobrador3@admin.com (contraseña: password)
 */
class LendingSeeder extends Seeder
{
    /** Centro de Trinidad, Beni (los clientes se reparten alrededor). */
    private const CENTER = [-14.8333, -64.9000];

    public function run(LoanService $loans, CashRegisterService $cash, PawnService $pawns): void
    {
        if (Loan::query()->exists()) {
            return;
        }

        $products = $this->products();
        $categories = $this->pawnCategories();
        $this->holidays();

        $cashier = $this->user('Cajero Principal', 'cajero@admin.com', 'Cajero');
        $collectors = collect(range(1, 3))->map(fn (int $n) => $this->user("Cobrador {$n}", "cobrador{$n}@admin.com", 'Cobrador'));
        $routes = collect([['Ruta Centro', '#0D6EFD'], ['Ruta Mercado', '#16A34A'], ['Ruta Pompeya', '#EA580C']])
            ->map(fn (array $r, int $i) => CollectionRoute::create(['name' => $r[0], 'color' => $r[1], 'collector_id' => $collectors[$i]->id, 'is_active' => true]));

        $customers = $this->placeCustomers();

        // Historia: hace 40 días se abrió una caja y se fueron dando préstamos
        Auth::setUser($cashier);
        $today = CarbonImmutable::today();
        $start = $today->subDays(40);
        Carbon::setTestNow($start->setTime(8, 30));
        $register = $cash->open($cashier, 8000000, ['200' => 400]);

        foreach ($customers->take(22) as $index => $customer) {
            $day = $start->addDays(intdiv($index * 40, 24));
            Carbon::setTestNow($day->setTime(9, 0));

            $product = $products[$index % 4 === 3 ? 'weekly' : ($index % 5 === 4 ? 'special' : 'daily')];
            $frequency = $index % 4 === 3 ? PaymentFrequency::Weekly : PaymentFrequency::Daily;
            $loan = $loans->request($customer, $product, [
                'principal' => [500, 800, 1000, 1500, 2000, 3000][$index % 6],
                'installments' => $product->suggestedInstallments($frequency),
                'frequency' => $frequency,
                'collection_route_id' => $routes[$index % 3]->id,
            ]);
            $loans->approve($loan, $cashier);
            if ($index >= 20) {
                continue; // Dos quedan aprobados esperando desembolso
            }
            $loans->disburse($loan, $register, $cashier);

            // Pagos día a día hasta hoy: unos puntuales, otros se atrasan
            $habit = $index % 6; // 0-3 puntuales, 4 se atrasa a veces, 5 dejó de pagar
            $collector = $collectors[$index % 3];
            for ($date = $day->addDay(); $date->lessThan($today); $date = $date->addDay()) {
                if ($date->isSunday() || ($habit === 5 && $date->greaterThan($day->addDays(8))) || ($habit === 4 && $date->day % 3 === 0)) {
                    continue;
                }
                Carbon::setTestNow($date->setTime(10 + $index % 6, ($index * 7) % 60));
                $loan->refresh();
                if ($loan->status->value !== 'active') {
                    break;
                }
                $installment = $loan->installments()->unpaid()->first();
                if (! $installment || $installment->due_date->greaterThan($date)) {
                    continue;
                }
                $amount = min((int) round((float) $loan->installment_amount * 100) * ($habit === 4 ? 2 : 1), $loans->outstandingCents($loan));
                $point = $customer->mapPoints()[0] ?? null;
                $loans->pay($loan, $amount, $index % 7 === 0 ? PaymentMethod::Qr : PaymentMethod::Cash, $collector, null, LoanPayment::CHANNEL_FIELD, $point ? [
                    'latitude' => $point['lat'] + 0.0003, 'longitude' => $point['lng'] - 0.0002, 'accuracy' => 12,
                ] : null);
            }

            if ($habit === 5) {
                Carbon::setTestNow($today->subDay()->setTime(11, 0));
                $loan->visits()->create([
                    'collector_id' => $collector->id, 'result' => VisitResult::Promise, 'promise_date' => $today->addDays(2),
                    'promise_amount' => $loan->installment_amount, 'notes' => 'Dice que paga el viernes, cobra su sueldo.', 'visited_at' => now(),
                ]);
            }
        }

        // Ayer en la tarde los cobradores rindieron lo cobrado
        Carbon::setTestNow($today->subDay()->setTime(19, 0));
        foreach ($collectors as $collector) {
            $pending = app(SettlementService::class)->pendingFor($collector);
            if ($pending['payments_count'] > 0) {
                app(SettlementService::class)->settle($collector, $register, $pending['expected_cash'], null);
            }
        }

        // Empeños
        Carbon::setTestNow($start->addDays(5)->setTime(15, 0));
        $pawns->importApproved($customers[22], [[
            'pawn_category_id' => $categories['jewelry']->id, 'description' => 'Cadena de oro con dije', 'weight_grams' => 12.5, 'karat' => 18,
            'features' => ['Tipo de joya' => 'Cadena'], 'appraised_value' => 4000,
        ]], ['principal' => 3000, 'term_months' => 1, 'storage_location' => 'Caja fuerte A-1'], $register);
        $pawns->importApproved($customers[23], [[
            'pawn_category_id' => $categories['phones']->id, 'description' => 'Samsung Galaxy A54', 'appraised_value' => 2200,
            'features' => ['Marca' => 'Samsung', 'Modelo' => 'A54', 'IMEI / Serie' => '356789104523871', 'Estado' => 'Bueno'],
        ], [
            'pawn_category_id' => $categories['phones']->id, 'description' => 'Tablet Lenovo M10', 'appraised_value' => 900,
            'features' => ['Marca' => 'Lenovo', 'Modelo' => 'M10'],
        ]], ['principal' => 1800, 'term_months' => 1, 'storage_location' => 'Estante B-3'], $register);
        Carbon::setTestNow($start->addDays(12)->setTime(16, 0));
        $pawns->importApproved($customers[0], [[
            'pawn_category_id' => $categories['motorcycles']->id, 'description' => 'Moto Honda XR150', 'appraised_value' => 12000,
            'features' => ['Marca' => 'Honda', 'Modelo' => 'XR150', 'Año' => '2021', 'Placa' => '3456-BTE', 'Custodia (física o solo documentos)' => 'Física'],
        ]], ['principal' => 6000, 'term_months' => 2, 'storage_location' => 'Garaje 2'], $register);

        // Recorridos GPS de hoy para el monitoreo
        foreach ($collectors as $i => $collector) {
            for ($m = 0; $m < 12; $m++) {
                Carbon::setTestNow($today->setTime(8, 0)->addMinutes($m * 20));
                CollectorLocation::create([
                    'user_id' => $collector->id,
                    'latitude' => self::CENTER[0] + ($i - 1) * 0.008 + $m * 0.0007,
                    'longitude' => self::CENTER[1] + ($i - 1) * 0.006 - $m * 0.0005,
                    'accuracy' => 10, 'battery' => 90 - $m * 3, 'recorded_at' => now(),
                ]);
            }
        }

        Carbon::setTestNow();
        Auth::forgetUser();
    }

    /**
     * @return array<string, LoanProduct>
     */
    private function products(): array
    {
        $base = ['collection_weekdays' => [1, 2, 3, 4, 5, 6], 'skip_holidays' => true, 'is_active' => true, 'min_amount' => 100, 'max_amount' => 20000];

        return [
            'daily' => LoanProduct::create([...$base, 'name' => 'Comerciante', 'description' => 'Negocios con venta diaria.', 'interest_rate' => 20, 'default_term_days' => 24, 'late_fee_type' => LateFeeType::Fixed, 'late_fee_value' => 2, 'grace_days' => 1]),
            'special' => LoanProduct::create([...$base, 'name' => 'Mercado', 'description' => 'Puestos del mercado.', 'interest_rate' => 25, 'default_term_days' => 30, 'late_fee_type' => LateFeeType::Fixed, 'late_fee_value' => 3, 'grace_days' => 1]),
            'weekly' => LoanProduct::create([...$base, 'name' => 'Emprendedor', 'description' => 'Talleres y emprendimientos.', 'interest_rate' => 15, 'default_term_days' => 48, 'late_fee_type' => LateFeeType::Percent, 'late_fee_value' => 1, 'grace_days' => 2]),
            'monthly' => LoanProduct::create([...$base, 'name' => 'Asalariado', 'description' => 'Con sueldo fijo.', 'interest_rate' => 18, 'default_term_days' => 78, 'late_fee_type' => LateFeeType::Percent, 'late_fee_value' => 0.5, 'grace_days' => 3]),
        ];
    }

    /**
     * @return array<string, PawnCategory>
     */
    private function pawnCategories(): array
    {
        return [
            'jewelry' => PawnCategory::factory()->jewelry()->create(),
            'silver' => PawnCategory::factory()->silver()->create(),
            'phones' => PawnCategory::factory()->create(),
            'appliances' => PawnCategory::factory()->create(['name' => 'Electrodomésticos', 'features' => ['Marca', 'Modelo', 'Serie', 'Estado']]),
            'motorcycles' => PawnCategory::factory()->vehicle()->create(),
            'cars' => PawnCategory::factory()->vehicle()->create(['name' => 'Automóviles', 'loan_to_value' => 40, 'monthly_interest_rate' => 6]),
        ];
    }

    private function holidays(): void
    {
        $year = now()->year;
        foreach ([
            "{$year}-12-25" => 'Navidad', ($year + 1).'-01-01' => 'Año Nuevo', ($year + 1).'-01-22' => 'Día del Estado Plurinacional',
            ($year + 1).'-05-01' => 'Día del Trabajo', ($year + 1).'-08-06' => 'Día de la Independencia', ($year + 1).'-11-18' => 'Aniversario del Beni',
        ] as $date => $name) {
            Holiday::firstOrCreate(['date' => $date], ['name' => $name]);
        }
    }

    private function user(string $name, string $email, string $role): User
    {
        $user = User::firstOrCreate(['email' => $email], ['name' => $name, 'password' => 'password', 'email_verified_at' => now(), 'is_active' => true]);
        $user->syncRoles([$role]);

        return $user;
    }

    /**
     * Clientes con domicilio en el mapa y, algunos, con su negocio.
     *
     * @return Collection<int, Customer>
     */
    private function placeCustomers(): Collection
    {
        $customers = Customer::orderBy('id')->take(24)->get();
        if ($customers->count() < 24) {
            $customers = $customers->concat(Customer::factory(24 - $customers->count())->create());
        }

        return $customers->values()->each(function (Customer $customer, int $i) {
            $angle = $i * 0.7;
            $distance = 0.004 + ($i % 6) * 0.003;
            $customer->update([
                'latitude' => round(self::CENTER[0] + sin($angle) * $distance, 7),
                'longitude' => round(self::CENTER[1] + cos($angle) * $distance, 7),
                'is_active' => true,
            ]);
            if ($i % 3 === 0) {
                $customer->addresses()->create([
                    'type' => AddressType::Business, 'address' => 'Mercado Campesino, puesto '.(10 + $i),
                    'reference' => 'Pasillo de verduras', 'visit_hours' => 'Lun a Sáb 7:00 a 13:00',
                    'latitude' => round(self::CENTER[0] - 0.003 + $i * 0.0001, 7), 'longitude' => round(self::CENTER[1] + 0.004, 7),
                ]);
            }
        });
    }
}
