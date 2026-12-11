<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasPaymentSplit;
use App\Models\Concerns\HasPublicCode;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Venta al contado de artículos del inventario: en efectivo, por QR o mixto. */
class Sale extends Model
{
    // REGLA DEL SISTEMA: eliminación lógica + quién registró / quién eliminó
    use Auditable;

    // Forma de pago: efectivo, QR o mixto
    use HasPaymentSplit;

    // En las URL y en React va el código público, nunca el id
    use HasPublicCode;

    protected $fillable = ['number', 'customer_id', 'buyer_name', 'cash_register_id', 'subtotal', 'discount', 'total', 'method', 'cash_amount', 'qr_amount', 'sold_at', 'notes'];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'method' => PaymentMethod::class,
            'cash_amount' => 'decimal:2',
            'qr_amount' => 'decimal:2',
            'sold_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }
}
