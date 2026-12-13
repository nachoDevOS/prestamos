<?php

namespace Database\Factories;

use App\Models\Code;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Code> */
class CodeFactory extends Factory
{
    /** @return array{code: string, codeable_type: string, codeable_id: UserFactory} */
    public function definition(): array
    {
        return [
            'code' => Code::generate(),
            'codeable_type' => (new User)->getMorphClass(),
            'codeable_id' => User::factory(),
        ];
    }
}
