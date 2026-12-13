<?php

use App\Models\CashRegister;
use App\Models\CollectorSettlement;
use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Loan;
use App\Models\LoanPayment;
use App\Models\Pawn;
use App\Models\PawnPayment;
use App\Models\Sale;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const OWNERS = [
        'customers' => Customer::class,
        'loans' => Loan::class,
        'loan_payments' => LoanPayment::class,
        'pawns' => Pawn::class,
        'pawn_payments' => PawnPayment::class,
        'cash_registers' => CashRegister::class,
        'collector_settlements' => CollectorSettlement::class,
        'inventory_items' => InventoryItem::class,
        'sales' => Sale::class,
    ];

    private const HISTORY = ['created_at', 'updated_at', 'registerUser_id', 'registerRole', 'deleteUser_id', 'deleteRole', 'deleted_at'];

    public function up(): void
    {
        $codes = null;
        foreach (array_keys(self::OWNERS) as $table) {
            $rows = DB::table($table)->select('code');
            $codes = $codes ? $codes->unionAll($rows) : $rows;
        }

        if (DB::query()->fromSub($codes, 'existing_codes')->groupBy('code')->havingRaw('count(*) > 1')->exists()) {
            throw new RuntimeException('Hay códigos públicos repetidos entre módulos. No se modificó ningún código.');
        }

        Schema::create('code', function (Blueprint $table): void {
            $table->id();
            $table->char('code', 16)->unique();
            $table->string('codeable_type');
            $table->unsignedBigInteger('codeable_id');
            $table->unique(['codeable_type', 'codeable_id']);
            $table->timestamps();
            $table->auditable();
        });

        foreach (self::OWNERS as $table => $type) {
            DB::table('code')->insertUsing(
                ['codeable_type', 'codeable_id', 'code', ...self::HISTORY],
                DB::table($table)->selectRaw('? as owner_type', [$type])->addSelect(['id', 'code', ...self::HISTORY])
            );

            $missing = DB::table($table.' as owners')
                ->leftJoin('code as codes', function (JoinClause $join) use ($type): void {
                    $join->on('codes.codeable_id', 'owners.id')
                        ->on('codes.code', 'owners.code')
                        ->where('codes.codeable_type', $type);
                })
                ->whereNull('codes.id')->exists();

            if ($missing) {
                throw new RuntimeException("No se pudieron verificar todos los códigos de {$table}.");
            }
        }

        foreach (array_keys(self::OWNERS) as $table) {
            Schema::table($table, function (Blueprint $table): void {
                $table->dropUnique(['code']);
                $table->dropColumn('code');
            });
        }
    }

    public function down(): void
    {
        foreach (self::OWNERS as $table => $type) {
            Schema::table($table, function (Blueprint $table): void {
                $table->char('code', 16)->nullable();
            });

            DB::table($table)->update([
                'code' => DB::table('code')->select('code')->where('codeable_type', $type)->whereColumn('codeable_id', "{$table}.id"),
            ]);

            Schema::table($table, function (Blueprint $table): void {
                $table->char('code', 16)->nullable(false)->change();
                $table->unique('code');
            });
        }

        Schema::drop('code');
    }
};
