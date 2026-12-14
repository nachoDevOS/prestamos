<?php

namespace Tests\Unit;

use App\Support\Money;
use PHPUnit\Framework\Attributes\RequiresPhpExtension;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

class MoneyTest extends TestCase
{
    #[RequiresPhpExtension('intl')]
    #[TestWith([6000, 'sesenta bolivianos con 00/100'])]
    #[TestWith([2105, 'veintiún bolivianos con 05/100'])]
    #[TestWith([150, 'un boliviano con 50/100'])]
    #[TestWith([100000000, 'un millón de bolivianos con 00/100'])]
    public function test_contract_amount_in_words(int $cents, string $expected): void
    {
        $this->assertSame($expected, Money::literal($cents));
    }
}
