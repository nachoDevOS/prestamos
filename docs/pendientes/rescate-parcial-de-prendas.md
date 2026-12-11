# Pendiente: rescatar una sola prenda de un empeño

**Estado:** pendiente · **Anotado:** 11/12/2026

## Problema

Un empeño es un solo contrato. Si tiene varias prendas (por ejemplo, un celular y un anillo de oro), el cliente solo puede rescatarlas **todas juntas**, pagando todo el capital. No puede llevarse solo el celular.

Hoy el cliente tiene dos opciones:

- Hacer dos empeños separados desde el principio.
- Amortizar capital, aunque igual sigue sin poder llevarse ninguna prenda hasta pagar todo.

## Lo que ya existe

- Cada prenda guarda **cuánto se le prestó**: `pawn_items.loan_amount`. Los empeños viejos lo tienen en `null`.
- El interés de cada prenda sale de la tasa de su categoría. El empeño guarda una sola tasa, que es el promedio según lo prestado en cada prenda (`PawnService::blendedRate`, guardada en `pawns.monthly_interest_rate` con 4 decimales).
- Ejemplo: celular Bs 300 al 10 % (Bs 30) más anillo Bs 512 al 8 % (Bs 40,96) da una tasa de 8,7389 % y un interés de Bs 70,96 al mes.

## Cómo debería funcionar

Ejemplo: el cliente quiere sacar solo el celular.

1. Pone el interés al día, igual que pasa hoy antes de pagar capital.
2. Paga el capital pendiente de esa prenda: Bs 300.
3. El celular pasa a `PawnItemStatus::Returned` y el anillo sigue `InCustody`.
4. El empeño sigue activo con capital de Bs 512 y su tasa se recalcula solo con las prendas que quedan. Como solo queda el anillo, la tasa pasa a 8 % y el interés a Bs 40,96 al mes.
5. Cuando se rescata la última prenda, el empeño pasa a `Redeemed`, como ahora.

## Cosas a decidir

- **Amortizaciones previas.** Si el cliente ya amortizó capital, falta decidir a qué prenda se le descuenta. Opción simple: repartirlo según lo prestado en cada prenda. Así el capital pendiente de una prenda queda como `loan_amount × capital pendiente ÷ capital original`.
- **Empeños viejos sin `loan_amount`.** Repartir según el avalúo, igual que hace `forfeit()` para calcular el costo de cada prenda. Otra opción: no permitir el rescate parcial en esos empeños.
- **Mínimo de meses.** `minimumMonths()` se aplica al rescatar todo. Falta decidir si también se aplica al rescatar una sola prenda.
- **Fecha de vencimiento.** Rescatar una prenda no debería cambiar la fecha de vencimiento del resto.

## Por dónde tocar

- `app/Services/PawnService.php`: crear un método nuevo `redeemItem(Pawn, PawnItem, CashRegister)`, o agregarle a `pay()` un parámetro con las prendas a rescatar. Recalcular la tasa con `blendedRate()` usando solo las prendas que siguen en custodia.
- `app/Enums/PawnPaymentType.php`: agregar un tipo nuevo, por ejemplo `PartialRedemption` ("Rescate parcial").
- `pawn_payments`: guardar qué prenda se rescató, por ejemplo con una columna `pawn_item_id` nullable. La tabla nueva o la columna debe seguir la regla de borrado lógico (`auditable()`).
- `app/Http/Controllers/Admin/PawnController.php`: agregar la ruta o acción y su validación.
- `resources/js/pages/admin/pawns/show.tsx`: poner un botón "Rescatar" en cada prenda que siga en custodia, con un diálogo que muestre el capital de la prenda, el interés pendiente y el total.
- Comprobante o recibo: mostrar qué prenda se devolvió.

## Tests a escribir

- Rescatar el celular de un empeño de celular y anillo: se cobra Bs 300 más el interés al día, el celular queda devuelto, el empeño sigue activo con Bs 512 y el próximo interés es Bs 40,96.
- Rescatar la última prenda deja el empeño como `Redeemed`.
- No se puede rescatar una prenda si el interés no está al día.
- Rescate parcial después de una amortización: el capital de la prenda se calcula de forma proporcional.
- La caja registra el ingreso.
