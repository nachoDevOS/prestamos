<?php

namespace App\Models\Concerns;

use App\Models\Code;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/** Identificador público de 16 caracteres. La autorización sigue a cargo de cada ruta. */
trait HasPublicCode
{
    public function initializeHasPublicCode(): void
    {
        $this->with[] = 'publicCode';
        $this->mergeHidden([$this->getKeyName(), 'publicCode']);
        $this->mergeAppends(['code']);
    }

    public static function bootHasPublicCode(): void
    {
        static::deleted(function (self $model): void {
            $model->publicCode?->delete();
        });

        static::restored(function (self $model): void {
            $model->publicCode?->restore();
        });
    }

    /** El registro y su código se guardan en la misma transacción, incluso con saveQuietly(). */
    protected function performInsert(Builder $query): bool
    {
        return $this->getConnection()->transaction(function () use ($query): bool {
            if (! parent::performInsert($query)) {
                return false;
            }

            $this->setRelation('publicCode', $this->publicCode()->create(['code' => Code::generate()]));

            return true;
        });
    }

    public function publicCode(): MorphOne
    {
        return $this->morphOne(Code::class, 'codeable')->withTrashed();
    }

    protected function code(): Attribute
    {
        return Attribute::get(fn (): ?string => $this->publicCode?->code);
    }

    public function getRouteKeyName(): string
    {
        return 'code';
    }

    public function resolveRouteBindingQuery(mixed $query, mixed $value, mixed $field = null): mixed
    {
        return ($field ?? $this->getRouteKeyName()) === 'code'
            ? $query->wherePublicCode($value)
            : parent::resolveRouteBindingQuery($query, $value, $field);
    }

    /** @param string|list<string> $codes */
    public function scopeWherePublicCode(Builder $query, string|array $codes): void
    {
        $query->whereIn($this->getQualifiedKeyName(), Code::query()
            ->select('codeable_id')->where('codeable_type', $this->getMorphClass())->whereIn('code', (array) $codes));
    }

    public static function publicCodeRule(?Builder $owners = null): Exists
    {
        $model = new static;

        return Rule::exists(Code::class, 'code')->withoutTrashed()
            ->where('codeable_type', $model->getMorphClass())
            ->where(fn (QueryBuilder $query) => $query->whereIn('codeable_id', ($owners ?? static::query())->select($model->getKeyName())));
    }
}
