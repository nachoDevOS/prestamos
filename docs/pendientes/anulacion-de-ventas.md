# Anulación de ventas

**Estado pendiente** · 14/12/2026

El [historial de ventas](../../resources/js/pages/admin/sales/index.tsx) permite consultar e imprimir. Falta acordar cómo anular una venta sin perder el registro original.

- Definir quién recibe el permiso propuesto `ventas.anular`, qué motivo se exige y cómo se registra al responsable.
- Decidir si la anulación siempre abarca la venta completa. Hay que devolver cada artículo a disponible una sola vez y mantener el vínculo con la venta anterior.
- Revertir los movimientos de caja respetando la separación entre efectivo y QR. Por ejemplo, para una venta de Bs 150 con Bs 100 en efectivo y Bs 50 por QR, hay que conciliar ambos importes.
- Si la caja ya cerró, elegir entre impedir la anulación o registrar la devolución en una caja abierta con referencia al cierre original. Definir cómo se verá en el arqueo, los indicadores y el recibo.

Antes de habilitar la acción, verificar los permisos, el estado de caja, los reintentos y la concurrencia con una nueva venta. La devolución y el cambio de disponibilidad deben quedar en la misma transacción. Conservar la venta, sus líneas y el historial de movimientos.

[Guía de ventas](../../GUIA.md#15-venta-de-artículos-del-inventario) · [Bitácora](../bitacora.md)
