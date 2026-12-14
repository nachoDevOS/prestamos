<?php

namespace Tests\Unit;

use App\Models\PawnInterest;
use App\Models\PawnInterestAdjustment;
use App\Services\PawnInterestSchedule;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

class PawnInterestScheduleTest extends TestCase
{
    #[TestWith([0, 1, 7555])]
    #[TestWith([0, 2, 7555])]
    #[TestWith([0, 3, 17556])]
    #[TestWith([1, 1, 0])]
    #[TestWith([1, 2, 10001])]
    #[TestWith([2, 0, 0])]
    public function test_uses_adjusted_cents_only_for_the_requested_months_and_projects_missing_months(int $covered, int $months, int $expected): void
    {
        $periods = [
            new PawnInterest(['period_number' => 1, 'interest_amount' => '75.55']),
            new PawnInterest(['period_number' => 2, 'interest_amount' => '0.00']),
        ];

        $this->assertSame($expected, (new PawnInterestSchedule)->pendingCents($covered, $months, 10001, $periods));
    }

    public function test_original_amount_survives_discount_waiver_and_restore(): void
    {
        $period = new PawnInterest(['interest_amount' => '100.01']);
        $period->setRelation('adjustments', collect());
        $this->assertSame('100.01', $period->originalAmount());

        foreach (['70.30', '0.00', '100.01'] as $newAmount) {
            $period->adjustments->push(new PawnInterestAdjustment(['previous_amount' => $period->interest_amount, 'new_amount' => $newAmount]));
            $period->interest_amount = $newAmount;
            $this->assertSame('100.01', $period->originalAmount());
        }
    }
}
