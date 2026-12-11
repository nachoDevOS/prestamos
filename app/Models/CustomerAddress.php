<?php

namespace App\Models;

use App\Enums\AddressType;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Lugar del cliente (negocio, trabajo…) con su pin en el mapa, para que el cobrador lo encuentre. */
class CustomerAddress extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    protected $fillable = ['customer_id', 'type', 'address', 'reference', 'visit_hours', 'latitude', 'longitude', 'photo'];

    protected function casts(): array
    {
        return ['type' => AddressType::class];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }
}
