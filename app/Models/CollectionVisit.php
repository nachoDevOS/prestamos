<?php

namespace App\Models;

use App\Enums\VisitResult;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Visita del cobrador a un cliente con su resultado, GPS y foto opcional. */
class CollectionVisit extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = [
        'loan_id', 'collector_id', 'loan_payment_id', 'result', 'promise_date', 'promise_amount', 'notes', 'photo',
        'latitude', 'longitude', 'accuracy', 'distance_meters', 'visited_at',
    ];

    protected function casts(): array
    {
        return [
            'result' => VisitResult::class,
            'promise_date' => 'date:Y-m-d',
            'promise_amount' => 'decimal:2',
            'visited_at' => 'datetime',
            'distance_meters' => 'integer',
        ];
    }

    public function loan(): BelongsTo
    {
        return $this->belongsTo(Loan::class)->withTrashed();
    }

    public function collector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collector_id')->withTrashed();
    }
}
