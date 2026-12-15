# Bitácora de Préstamos

[Guía del proyecto](../GUIA.md) · [Pendientes](pendientes/)

Cada entrada registra el comportamiento que cambió, cómo se comprobó y qué queda por revisar. Las entradas más recientes van primero.

## 15/12/2026

### Panel · Un solo límite de subida y un archivo por vez

Las variables `UPLOAD_IMAGE_MAX_MB`, `UPLOAD_FILE_MAX_MB` y `UPLOAD_LOAN_ATTACHMENTS_MAX` se reemplazaron por `UPLOAD_MAX_MB`, por defecto 5. Vale para toda foto o archivo. [UploadLimits](../app/Support/UploadLimits.php) ofrece `rule()`, `messages()` y `forPages()`. Las pantallas reciben `uploads.max_mb`. El tope de 10 adjuntos por préstamo quedó fijo en `LoanAttachment::MAX_PER_LOAN`.

Los adjuntos de préstamos se suben de a uno. La [solicitud](../resources/js/pages/admin/loans/create.tsx) acepta un archivo opcional con el campo `attachment`, y la [ficha](../resources/js/components/admin/lending/loan-attachments.tsx) sube uno por vez. [LoanAttachmentService](../app/Services/LoanAttachmentService.php) recibe un solo archivo. Las fotos de clientes, inventario, fachadas, prendas y visitas pasaron de 3 o 4 MB a 5 MB por defecto. Se actualizaron `.env.example` y la guía en [§17](../GUIA.md#17-archivos-adjuntos-de-préstamos) y [§20](../GUIA.md#20-límites-de-subida).

[LoanAttachmentTest](../tests/Feature/Lending/LoanAttachmentTest.php) cubre el archivo privado en el disco del sistema, el rechazo sin restos, el mismo tope para fotos y archivos, el acceso por permiso y el tope de 10 con baja lógica. La suite completa pasó con 257 pruebas y 2.619 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. No se revisó en navegador.

### Préstamos · Adjuntos en el disco del sistema

Los adjuntos de préstamos dejaron de usar la variable `ATTACHMENTS_DISK`. [LoanAttachmentService](../app/Services/LoanAttachmentService.php) los guarda en el disco de `FILESYSTEM_DISK`, igual que las fotos, pero con visibilidad privada y nombre aleatorio. Siguen saliendo solo por [LoanAttachmentController](../app/Http/Controllers/Admin/LoanAttachmentController.php). Se quitaron la clave `attachments` de [config/filesystems.php](../config/filesystems.php) y la variable de `.env.example`. Se actualizó la guía en [§17](../GUIA.md#17-archivos-adjuntos-de-préstamos). Pasaron las 5 pruebas de [LoanAttachmentTest](../tests/Feature/Lending/LoanAttachmentTest.php) con el disco simulado. No se probó contra el bucket real: si el bucket es público por política, los adjuntos también lo son para quien conozca la dirección exacta.

### Panel · Límites de subida desde el .env

Las fotos y los archivos del sistema tienen topes configurables:

- `UPLOAD_IMAGE_MAX_MB`, por defecto 4, para fotos de clientes, fachadas, prendas, inventario y visitas.
- `UPLOAD_FILE_MAX_MB`, por defecto 5, para cada adjunto de préstamo.
- `UPLOAD_LOAN_ATTACHMENTS_MAX`, por defecto 10, para los adjuntos de cada préstamo.

[config/uploads.php](../config/uploads.php) y [UploadLimits](../app/Support/UploadLimits.php) reemplazan los valores fijos en [CustomerRequest](../app/Http/Requests/Admin/CustomerRequest.php), [InventoryItemRequest](../app/Http/Requests/Admin/InventoryItemRequest.php), [PawnController](../app/Http/Controllers/Admin/PawnController.php), [CustomerAddressController](../app/Http/Controllers/Admin/CustomerAddressController.php), [CollectorController](../app/Http/Controllers/Field/CollectorController.php) y [LoanAttachmentService](../app/Services/LoanAttachmentService.php). Los mensajes indican el tope en MB. [HandleInertiaRequests](../app/Http/Middleware/HandleInertiaRequests.php) comparte los topes como `uploads`. [useUploadLimits](../resources/js/hooks/use-upload-limits.ts) los usa para avisar antes de enviar en la foto de clientes e inventario, las prendas, las fachadas, las visitas y los adjuntos. Se documentaron las variables en `.env.example` y la guía en [§20](../GUIA.md#20-límites-de-subida).

Antes, las fotos de clientes, inventario y fachadas tenían un tope de 3 MB, y las de prendas y visitas, de 4 MB. Ahora todas usan 4 MB por defecto. Las pruebas de [LoanAttachmentTest](../tests/Feature/Lending/LoanAttachmentTest.php) y [CustomerManagementTest](../tests/Feature/Admin/CustomerManagementTest.php) cambian los topes por configuración y verifican mensajes y datos compartidos. La suite completa pasó con 257 pruebas y 2.609 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. No se revisó en navegador. El PHP local acepta 5 MB por archivo y 10 MB por envío.

### Préstamos · Fecha del préstamo y resumen antes de registrar

La [solicitud](../resources/js/pages/admin/loans/create.tsx) agrega **Fecha del préstamo** junto al tipo. Arranca en hoy y admite fechas pasadas o hasta un año adelante. La simulación y el desembolso cuentan las cuotas desde ella, mientras que la caja registra la salida el día real del desembolso. La [migración](../database/migrations/2026_12_15_043628_add_loan_date_to_loans_table.php) suma `loans.loan_date`, nulo en los préstamos anteriores, que siguen contando desde el desembolso. [LoanService::disburse](../app/Services/LoanService.php) usa esa fecha y la [ficha](../resources/js/pages/admin/loans/show.tsx) la muestra. **Registrar solicitud** abre el [resumen](../resources/js/components/admin/lending/loan-request-confirm.tsx) con cliente, condiciones, importes, vencimientos, renovación, archivos y observaciones, y avisa si la fecha es pasada. Se actualizó la guía en [§19](../GUIA.md#19-plazo-de-los-préstamos).

Se aplicó la migración en MySQL local. [LendingScreensTest](../tests/Feature/Lending/LendingScreensTest.php) comprueba que se rechaza una fecha a más de un año, que un préstamo con fecha pasada empieza a vencer desde ella y que la salida de caja queda en el día del desembolso. La suite completa pasó con 256 pruebas y 2.595 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. No se revisó en navegador.

### Préstamos · Plazo en días y cuotas según la frecuencia

En la [solicitud](../resources/js/pages/admin/loans/create.tsx), el plazo se escribe en días. Arranca con el valor del tipo, se puede ajustar y tiene un enlace para volver al sugerido. Cambiar la frecuencia o los días de cobro ya no modifica el plazo. Debajo se muestran las cuotas y los días de cobro: 24 días semanales equivalen a 4 cuotas semanales y 24 días de cobro. [LoanController](../app/Http/Controllers/Admin/LoanController.php) recibe `term_days` y calcula las cuotas con [PaymentFrequency::installmentsFor](../app/Enums/PaymentFrequency.php) al simular y al registrar. Ya no acepta un número de cuotas enviado directamente. Los préstamos existentes no cambian. Se actualizó la guía en [§19](../GUIA.md#19-plazo-de-los-préstamos).

La solicitud arranca sin tipo de préstamo elegido. El selector muestra "Elige un tipo de préstamo…", y el plazo y el interés quedan vacíos hasta elegirlo. El botón **Registrar solicitud** espera el tipo y el cliente.

En pantallas anchas, la simulación y el botón **Registrar solicitud** quedan fijos juntos al desplazar. Antes, el botón quedaba debajo de la tarjeta. El cronograma ajusta su alto a la ventana para que el botón siga visible.

[LendingScreensTest](../tests/Feature/Lending/LendingScreensTest.php) comprueba la simulación de 24 días semanales con 4 cuotas, el registro de 36 días ajustados con 6 cuotas y que un número de cuotas enviado a mano se ignora. La suite completa pasó con 255 pruebas y 2.578 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. No se revisó en navegador.

## 14/12/2026

### Préstamos · Tipos sin mora

[LateFeeType](../app/Enums/LateFeeType.php) suma la opción **Sin mora** (`none`). En [tipos de préstamo](../resources/js/pages/admin/catalogs/loan-products.tsx), el formulario oculta el valor y los días de gracia. [LoanProductRequest](../app/Http/Requests/Admin/LoanProductRequest.php) los guarda en cero y la lista muestra "Sin mora". La [solicitud](../resources/js/pages/admin/loans/create.tsx) y la [ficha](../resources/js/pages/admin/loans/show.tsx) lo indican. [LoanService::refreshLateFees](../app/Services/LoanService.php) no calcula recargo para esos préstamos. Las cuotas atrasadas siguen contando como vencidas. No hizo falta migración, porque la columna ya admitía el valor. Se actualizó la guía en [§18](../GUIA.md#18-tipos-de-préstamo-sin-mora).

Dos pruebas nuevas en [LoanServiceTest](../tests/Feature/Lending/LoanServiceTest.php) cubren el guardado en cero y la ausencia de recargo con cuotas vencidas. La suite completa pasó con 255 pruebas y 2.576 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. No se revisó en navegador. Los préstamos existentes conservan la regla de mora con la que se registraron.

Un tipo nuevo empieza en **Sin mora**. Si se cambia a fijo o porcentaje, el formulario propone Bs 2 o 2 % por día y 1 día de gracia.

### Préstamos · Archivos adjuntos

La [solicitud](../resources/js/pages/admin/loans/create.tsx) acepta fotos y PDF con el [selector de archivos](../resources/js/components/admin/lending/attachment-picker.tsx). La [ficha](../resources/js/pages/admin/loans/show.tsx) muestra el [panel de archivos](../resources/js/components/admin/lending/loan-attachments.tsx) para ver, descargar, subir y quitar. Se admiten JPG, PNG, WEBP o PDF de hasta 5 MB, con un máximo de 10 adjuntos vigentes por préstamo. Ver usa `prestamos.ver`; subir y quitar, `prestamos.crear`.

[LoanAttachment](../app/Models/LoanAttachment.php) tiene auditoría, baja lógica y código público. [LoanAttachmentService](../app/Services/LoanAttachmentService.php) valida, bloquea el préstamo para respetar el tope y borra los archivos recién escritos si falla la base. [LoanController](../app/Http/Controllers/Admin/LoanController.php) registra la solicitud y los adjuntos en una transacción. [LoanAttachmentController](../app/Http/Controllers/Admin/LoanAttachmentController.php) entrega el archivo solo con permiso y desde su propio préstamo, con `nosniff` y sin caché compartida. Los archivos van al disco de `FILESYSTEM_DISK`, como privados. Se actualizaron las [rutas](../routes/admin.php), [los tipos](../resources/js/types/admin/lending.ts) y la guía en [§3](../GUIA.md#3-mapa-de-carpetas) y [§17](../GUIA.md#17-archivos-adjuntos-de-préstamos).

Se aplicó en MySQL local la [migración](../database/migrations/2026_12_15_034120_create_loan_attachments_table.php), que solo crea la tabla. [LoanAttachmentTest](../tests/Feature/Lending/LoanAttachmentTest.php) cubre alta con la solicitud, rechazo sin restos, acceso por permiso y préstamo, descarga, tope y baja lógica. La suite completa pasó con 253 pruebas y 2.568 aserciones. Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. Pint también normalizó el formato previo de `config/filesystems.php`. No se probó en navegador ni con un bucket privado.

**Límites conocidos** · El cobrador tiene `prestamos.ver` y puede abrir los adjuntos de cualquier préstamo, igual que la ficha. Ese alcance sigue en los hallazgos pendientes de acceso. En producción, `local` requiere conservar `storage/app/private` entre despliegues.

### Préstamos · Sin tarjetas de indicadores

La [lista de préstamos](../resources/js/pages/admin/loans/index.tsx) ya no muestra Cartera por cobrar, En mora, Por aprobar / desembolsar ni Cobrado hoy. El filtro de estado sigue ofreciendo **En mora** y **Solicitado**. [LoanController](../app/Http/Controllers/Admin/LoanController.php) dejó de calcular `stats`. El tablero conserva sus indicadores.

Pasaron las 7 pruebas que consultan la lista, con 304 aserciones, además de Pint, ESLint y TypeScript. No se revisó en navegador.

### Ventas · Sin tarjetas de indicadores

El [historial de ventas](../resources/js/pages/admin/sales/index.tsx) ya no muestra Ventas de hoy, Total de hoy ni Total del mes. [SaleController](../app/Http/Controllers/Admin/SaleController.php) dejó de calcular `stats`. Se ajustaron [InventorySaleTest](../tests/Feature/Lending/InventorySaleTest.php) y la guía en [§15](../GUIA.md#15-venta-de-artículos-del-inventario).

Pasaron 18 pruebas con 341 aserciones, además de Pint, ESLint y TypeScript. No se revisó en navegador.

### Panel · Filtros de tablas como Empeños

La [barra de tablas](../resources/js/components/admin/common/table-toolbar.tsx) acerca por defecto los filtros al buscador en escritorio. En celular, cuando la pantalla informa `mobileFilterCount`, el buscador muestra "Buscar…" y los filtros se agrupan bajo **Filtros**. Se aplicó en [clientes](../resources/js/pages/admin/customers/index.tsx), [préstamos](../resources/js/pages/admin/loans/index.tsx), [usuarios](../resources/js/components/admin/users/users-toolbar.tsx), [ventas](../resources/js/pages/admin/sales/index.tsx), [inventario](../resources/js/pages/admin/inventory/index.tsx) y el [ejemplo de productos](../resources/js/pages/admin/examples/products.tsx). Los selectores de estado, ruta y rol usan el ancho de Empeños. Las tablas sin filtros no cambian. Se actualizó la guía en [§7](../GUIA.md#7-cómo-está-hecho-profesional-y-cómo-reutilizarlo).

Pasaron Prettier, ESLint y TypeScript. No se revisó en navegador.

### Panel · Sin indicaciones de teclado en pantalla

La interfaz ya no muestra atajos ni teclas. Se quitaron el `(F2)` del buscador del [punto de venta](../resources/js/pages/admin/sales/pos.tsx), la tecla Enter en los resultados y en la ayuda del carrito vacío del [carrito](../resources/js/components/admin/sales/cart.tsx), el aviso Enter del [buscador de tablas](../resources/js/components/admin/common/table-toolbar.tsx) y el `Ctrl K` y la ayuda de teclas del [buscador rápido](../resources/js/components/admin/layout/command-menu.tsx). Los atajos siguen funcionando. Se conservaron los textos de ayuda de los campos de etiquetas que piden presionar Enter, porque explican cómo cargar el dato.

Pasaron Prettier, ESLint y TypeScript. No se revisó en navegador.

### Inventario · Sin tarjetas de indicadores y filtros como Empeños

El [inventario](../resources/js/pages/admin/inventory/index.tsx) ya no muestra las tarjetas Disponibles, Costo en inventario, Valor de venta y Vendido este mes. El listado empieza en la tabla. [InventoryController](../app/Http/Controllers/Admin/InventoryController.php) dejó de calcular y enviar `stats`. Los indicadores de ventas del historial no cambian. La barra de filtros copia la de Empeños: estado, categoría y origen quedan junto al buscador en escritorio y se agrupan bajo **Filtros** en celular. El buscador indica que acepta número, código, nombre o descripción.

Pasaron [InventoryManualTest](../tests/Feature/Lending/InventoryManualTest.php) e [InventorySaleTest](../tests/Feature/Lending/InventorySaleTest.php) con 34 pruebas y 524 aserciones, además de Pint, TypeScript y ESLint. No se revisó en navegador.

### Inventario · Registro manual y origen de los artículos

El [inventario](../resources/js/pages/admin/inventory/index.tsx) permite registrar de 1 a 50 unidades en una operación. Cada una tiene número propio, código público y auditoría. El [formulario](../resources/js/components/admin/lending/manual-inventory-dialog.tsx) exige categoría activa, calcula el margen por unidad y reutiliza el campo de foto del formulario de clientes. La edición y la baja lógica se limitan a manuales disponibles. Estas acciones no mueven caja. El listado filtra por origen, muestra el número de contrato de las prendas adjudicadas y enlaza la ficha con permiso. Los [resultados y el carrito](../resources/js/components/admin/sales/cart.tsx) indican el origen sin modificar el cobro.

[InventoryItemRequest](../app/Http/Requests/Admin/InventoryItemRequest.php) valida los datos y [InventoryService](../app/Services/InventoryService.php) agrupa el alta en una transacción y bloquea cada artículo al editar o dar de baja. [InventoryController](../app/Http/Controllers/Admin/InventoryController.php), [SaleController](../app/Http/Controllers/Admin/SaleController.php), [InventoryItem](../app/Models/InventoryItem.php) y [PawnService](../app/Services/PawnService.php) usan el origen definido en [InventoryOrigin](../app/Enums/InventoryOrigin.php). Se actualizaron las [rutas](../routes/admin.php), los [roles](../config/roles.php), [los tipos](../resources/js/types/admin/lending.ts) y la guía en [§3](../GUIA.md#3-mapa-de-carpetas), [§8](../GUIA.md#8-roles-y-permisos), [§15](../GUIA.md#15-venta-de-artículos-del-inventario) y [§16](../GUIA.md#16-registro-manual-de-inventario).

Se aplicaron en MySQL las migraciones de [origen](../database/migrations/2026_12_14_193210_add_origin_to_inventory_items_table.php) y [permisos](../database/migrations/2026_12_14_193210_grant_manual_inventory_permissions.php). Había un artículo de empeño y cero manuales. Se verificaron el índice, la columna obligatoria y cero discrepancias. El permiso de ventas anterior conservaba asignaciones tras la baja lógica. Se aisló ese registro y se adaptó la [migración de ventas](../database/migrations/2026_12_14_154817_grant_sales_permissions.php) para instalaciones nuevas y actualizaciones. En la base local, Administrador y Gerente tienen los cuatro permisos de inventario y Cajero conserva solo la consulta.

Pasaron las 16 pruebas de [InventoryManualTest](../tests/Feature/Lending/InventoryManualTest.php) con 179 aserciones, incluidas la migración en ambos sentidos en SQLite y la venta de una unidad manual. También se verificaron [InventorySaleTest](../tests/Feature/Lending/InventorySaleTest.php) y [PawnServiceTest](../tests/Feature/Lending/PawnServiceTest.php). La suite completa pasó con 249 pruebas y 2.522 aserciones. Pasaron Pint, Prettier, TypeScript, ESLint y la compilación. Vite conservó los dos avisos sobre fondos laterales JPG y SVG. Las fotos se probaron con almacenamiento simulado. No se hicieron ventas ni altas manuales en MySQL ni una revisión visual en navegador. La [anulación de ventas](pendientes/anulacion-de-ventas.md) sigue pendiente.

### Ventas · Punto de venta e historial

El [punto de venta](../resources/js/pages/admin/sales/pos.tsx) reemplaza el catálogo de Inventario. Se puede comenzar con artículos marcados, buscar por número, código, nombre o descripción y agregar con Enter. Los [componentes de ventas](../resources/js/components/admin/sales/) muestran la cantidad informativa del lote, impiden duplicados y permiten elegir un cliente activo, escribir un nombre o vender al público. Se admite descuento, efectivo con vuelto, QR y pago mixto. El carrito se conserva al recargar en la misma pestaña y caja mediante Inertia y almacenamiento de sesión. No reserva prendas. Al actualizarlo se quitan las vendidas y se revisan los precios.

Las [rutas](../routes/admin.php), el [menú](../resources/js/components/admin/layout/navigation.ts) y el [catálogo de roles](../config/roles.php) separan `ventas.crear` del acceso al [historial](../resources/js/pages/admin/sales/index.tsx) y los recibos con `ventas.ver`. [SaleController](../app/Http/Controllers/Admin/SaleController.php) resuelve los códigos públicos y los filtros. [SaleService](../app/Services/SaleService.php) verifica al cliente en la transacción y conserva su nombre al cobrar. Se aplicaron localmente las migraciones de [permisos](../database/migrations/2026_12_14_154817_grant_sales_permissions.php) y [nombre del comprador](../database/migrations/2026_12_14_154836_expand_buyer_name_on_sales_table.php). La columna admite los cinco campos de nombre de la ficha y los espacios, hasta 404 caracteres. El nombre libre sigue limitado a 120. Ver la [guía de ventas](../GUIA.md#15-venta-de-artículos-del-inventario).

Pasaron las 18 pruebas de [InventorySaleTest](../tests/Feature/Lending/InventorySaleTest.php) con 346 aserciones, las 111 de Lending con 1.409 y las 233 de la suite completa con 2.342. También pasaron Pint, Prettier, TypeScript, ESLint y la compilación. Vite mantuvo los avisos previos de los fondos laterales JPG y SVG. Se revisaron las rutas y el CSS generado. Chrome no autorizó la automatización, por lo que faltó la comprobación visual en escritorio, móvil y modo oscuro. No se hicieron ventas reales. Sigue pendiente la [anulación de ventas](pendientes/anulacion-de-ventas.md).

### Panel · Tamaño de los botones

Se tomó **Nuevo empeño** como referencia. [Button](../resources/js/components/ui/button.tsx) y [app.css](../resources/css/app.css) comparten la altura de 32 px en escritorio y 44 px en celular. Se quitaron tamaños propios de las acciones de inventario, carrito anterior, cobro anterior, empeños, préstamos, clientes y administración. El [selector de pago](../resources/js/components/admin/common/payment-method-field.tsx) usa el mismo componente. En [Inventario](../resources/js/pages/admin/inventory/index.tsx), la cantidad y el importe aparecen al lado de **Vender** para que el botón conserve su ancho. Las acciones de tabla siguen compactas. Ver la [guía de botones](../GUIA.md#tamaño-de-los-botones-del-panel).

Se revisaron en el código 119 usos de `Button` con texto y 7 de ícono en las páginas y componentes de administración, fuera de los ejemplos. Se comprobaron las alturas en el CSS compilado. Pasaron Prettier, ESLint, TypeScript y la compilación, con los dos avisos previos de Vite sobre fondos laterales. La revisión fue de código y estilos, sin comprobación visual en dispositivos. No se modificó la lógica de negocio.

### Inventario y ventas · Catálogo, carrito y cobro

El botón **Vender** del [inventario](../resources/js/pages/admin/inventory/index.tsx) abre **Nueva venta** con los artículos marcados o el carrito vacío. El catálogo anterior permite buscar disponibles y filtrar por categoría. El cobro anterior admite descuento, efectivo, QR, pago mixto y cálculo del cambio. El [recibo](../resources/js/pages/admin/receipt.tsx) se puede reimprimir desde **Vendido**. Ver la [guía de venta](../GUIA.md#15-venta-de-artículos-del-inventario).

Las [rutas](../routes/admin.php) usan `inventario.crear`. [InventoryController](../app/Http/Controllers/Admin/InventoryController.php) prepara el carrito y el recibo con [InventoryItem](../app/Models/InventoryItem.php) y [SaleItem](../app/Models/SaleItem.php). [SaleService](../app/Services/SaleService.php) revisa la caja, la disponibilidad y los precios bajo bloqueo. La edición del precio también verifica la disponibilidad bajo bloqueo. El carrito es temporal, cada lote se vende completo y solo la confirmación mueve caja.

Pasaron 91 pruebas con 1.385 aserciones, incluidas las 10 de [InventorySaleTest](../tests/Feature/Lending/InventorySaleTest.php). Pasaron Pint, Prettier, ESLint, TypeScript y la compilación. Vite mantuvo los dos avisos previos sobre fondos laterales. En Chrome se verificaron el botón y la carga del catálogo. La revisión manual se interrumpió antes de completar el recorrido del carrito y el cobro. Se probaron las ventas con datos ficticios y no se registraron operaciones reales.

### Navegación · Orden de Operaciones

En el [menú compartido](../resources/js/components/admin/layout/navigation.ts), **Inventario y ventas** aparece debajo de **Empeños** y encima de **Clientes**. El cambio también se refleja en el buscador Ctrl+K. Se conservaron las rutas y los permisos. Se verificó el orden y pasaron ESLint y la compilación. Vite mantuvo los dos avisos previos sobre los fondos laterales.

### Empeños · Revisión de fechas, contrato y caja

Se revisaron el [formulario](../resources/js/pages/admin/pawns/create.tsx), la [validación](../app/Http/Controllers/Admin/PawnController.php), la [aprobación](../app/Services/PawnService.php), los [cortes](../app/Services/PawnInterestSchedule.php) y la [tarea diaria](../routes/console.php). Pasaron las 215 pruebas del proyecto con 1.996 aserciones. Se repitieron 80 pruebas de empeños, cobros y pantallas con la hora de Bolivia solo en el proceso de pruebas. También pasaron la revisión de sintaxis PHP, Prettier, ESLint, TypeScript y la compilación. Vite mantiene dos avisos sobre los fondos laterales.

Queda por decidir el [horario del calendario de empeños](pendientes/calendario-de-empenos.md). Se conservó la configuración de la aplicación. La revisión no incluyó nuevas operaciones en el navegador ni movimientos de caja reales.

### Empeños · Fecha de inicio e intereses acumulados

En el [formulario](../resources/js/pages/admin/pawns/create.tsx) se puede elegir hoy o una fecha anterior y corregirla mientras el empeño esté pendiente. La [ficha](../resources/js/pages/admin/pawns/show.tsx) muestra la fecha antes de confirmar. [PawnController](../app/Http/Controllers/Admin/PawnController.php) valida la fecha con el calendario de Laravel. La [migración](../database/migrations/2026_12_14_142937_add_proposed_date_to_pawns_table.php) agrega `proposed_date` a [Pawn](../app/Models/Pawn.php) y mantiene los pendientes fuera de los desembolsos.

Al aprobar, [PawnService](../app/Services/PawnService.php) verifica la fecha bajo bloqueo y genera los meses iniciados desde la fecha elegida. El vencimiento y el [contrato](../app/Services/PawnContractService.php) usan los cortes de [PawnInterestSchedule](../app/Services/PawnInterestSchedule.php). La aprobación y la salida de caja conservan su fecha real. Los pendientes anteriores sin fecha mantienen el inicio al aprobar si se dejan sin editar. Ver [guía](../GUIA.md#13-aprobación-de-empeños).

Se aplicó la migración local y pasaron 88 pruebas con 1.200 aserciones, incluidas las [pruebas de fechas y aprobación](../tests/Feature/Lending/PawnServiceTest.php), Pint, Prettier, ESLint, TypeScript y la compilación. Vite mantuvo los dos avisos sobre fondos laterales. En Chrome se verificaron la ubicación del campo y el valor inicial. La revisión se interrumpió antes de comprobar el desplegable. La validación de fechas futuras se probó en el servidor. No se guardaron operaciones reales.

### Empeños · Uso desde el celular

La [lista](../resources/js/pages/admin/pawns/index.tsx) muestra un resumen por cliente y empeño con acciones visibles. La [barra de búsqueda](../resources/js/components/admin/common/table-toolbar.tsx) agrupa los filtros en celular. La [ficha](../resources/js/pages/admin/pawns/show.tsx) abre los vigentes en Cobros y separa Prendas y Detalles. Los diálogos de cobro, rescate, [ajuste](../resources/js/components/admin/lending/pawn-interest-adjustment.tsx) y paso a inventario se abren desde abajo. El [formulario](../resources/js/pages/admin/pawns/create.tsx) permite agregar otra prenda al final. Se adaptaron los [campos por prenda](../resources/js/components/admin/lending/pawn-item-row.tsx) y los [controles táctiles](../resources/css/app.css). Se conservan la tabla de escritorio, los permisos y los cálculos. Ver [guía de uso](../GUIA.md#empeños-desde-el-celular).

Se usaron componentes reales y datos ficticios en Chrome a 320, 390, 430, 667 y 1.366 px. Se verificaron la lista, los formularios, la ficha, la selección de meses y el tamaño de los diálogos. En los tres anchos menores se comprobó con toques simulados que los filtros se abren y sus etiquetas iniciales se leen completas. Pasaron 65 pruebas de empeños, TypeScript, ESLint y la compilación. Vite conserva dos avisos sobre los fondos laterales. No se probaron dispositivos físicos ni se enviaron operaciones reales.

### Interfaz general · Cierre de modales

[DialogContent](../resources/js/components/ui/dialog.tsx) y [SheetContent](../resources/js/components/ui/sheet.tsx) impiden que un clic o toque fuera cierre la ventana. El [buscador](../resources/js/components/admin/layout/command-menu.tsx) y el [menú lateral móvil](../resources/js/components/ui/sidebar.tsx) ahora muestran la X. Se conservan Escape, los botones del formulario y el cierre al completar una operación. Ver [guía de modales](../GUIA.md#cierre-de-ventanas-modales).

Se revisaron los 27 usos de DialogContent y el panel móvil. Pasaron nueve comprobaciones en Chrome con componentes reales y datos ficticios a 1.100 y 390 píxeles. Se verificaron el ajuste de interés, las confirmaciones, una ficha de detalle, el buscador y el menú móvil, incluida la conservación del texto. Los toques se simularon en Chrome. Pasaron ESLint, TypeScript y la compilación con los dos avisos previos de Vite sobre los fondos laterales.

## 13/12/2026

### Empeños · Motivo del ajuste de interés

El [formulario](../resources/js/components/admin/lending/pawn-interest-adjustment.tsx) muestra cuántas letras faltan para llegar a 15. [PawnService](../app/Services/PawnService.php) exige el mismo mínimo para descontar, condonar o restaurar. Se cuentan letras Unicode y se conserva el máximo de 500 caracteres. Los motivos anteriores se mantienen.

Pasaron 65 pruebas de empeños, incluidas las [pruebas del límite](../tests/Feature/Lending/PawnServiceTest.php), Pint, ESLint, TypeScript y la compilación. Se comprobó en Chrome el bloqueo con 14 letras más números y signos, y la habilitación con 15 letras incluida una vocal con tilde. Vite conserva los dos avisos sobre los fondos laterales.

### Empeños · Ajustes de interés por mes

La [ficha](../resources/js/pages/admin/pawns/show.tsx) permite descontar, condonar y restaurar el importe de un mes generado y pendiente con el permiso `empenos.ajustar_interes`. El [formulario](../resources/js/components/admin/lending/pawn-interest-adjustment.tsx) exige un motivo, muestra el descuento y permite consultar el historial después del cobro. Ver [guía de uso y despliegue](../GUIA.md#ajustar-un-interés-generado).

[PawnService](../app/Services/PawnService.php) bloquea el empeño y comprueba la versión del ajuste. [PawnInterestAdjustment](../app/Models/PawnInterestAdjustment.php) conserva autor, rol, fecha, motivo y ambos importes. [PawnInterestSchedule](../app/Services/PawnInterestSchedule.php) usa los importes guardados y proyecta solo los meses faltantes. La lista, la ficha, el reporte, el cobro y el rescate reflejan el cambio. El ajuste deja intactos caja, contrato, tasa y fechas. Se aplicó la migración local y se sincronizó el catálogo sin reasignar roles existentes.

Pasaron 209 pruebas de PHPUnit con 1.892 aserciones, incluidas [7 unitarias](../tests/Unit/PawnInterestScheduleTest.php) y las [pruebas del flujo](../tests/Feature/Lending/PawnServiceTest.php) de permisos, importes inválidos, cambios concurrentes, condonación, restauración, recibos y rescate. También pasaron Pint, TypeScript, ESLint y la compilación. En Chrome se revisó el modal con datos ficticios en escritorio claro y móvil oscuro. Vite mantiene dos avisos anteriores sobre fondos laterales. Los meses condonados se vinculan al siguiente cobro positivo y quedan fuera del cupo de 24 meses con importe.

### Empeños e inventario · Campo numérico de venta

[SalePriceField](../resources/js/components/admin/lending/sale-price-field.tsx) usa `type="number"`, mínimo de Bs 1 y pasos de Bs 1. En Chrome se verificaron el incremento nativo, el bloqueo de teclas y pegados inválidos y el recálculo de importes con datos ficticios. La apariencia de las flechas depende del navegador. Pasaron 15 pruebas de precios y transferencias, ESLint, TypeScript y la compilación.

### Empeños e inventario · Precios de venta enteros

El [campo compartido](../resources/js/components/admin/lending/sale-price-field.tsx) y la [validación del servidor](../app/Support/SalePrice.php) aceptan solo enteros positivos de hasta 12 cifras, tanto al pasar prendas a inventario como al editar su precio. El [precio sugerido](../app/Services/PawnService.php) se redondea al boliviano más cercano. Se conservan el avalúo, el costo y los precios históricos. Ver [guía de precios](../GUIA.md#14-precio-de-venta-al-pasar-a-inventario).

Pasaron 63 pruebas de empeños, pagos y pantallas, Pint, ESLint, TypeScript y compilación. En Chrome se usaron datos ficticios y entradas simuladas para comprobar el rechazo de cero, signos, letras, decimales y valores demasiado largos. Se verificó el bloqueo de la confirmación con un campo vacío. No se modificaron registros reales.

### Empeños · Precio de venta al pasar a inventario

El [modal](../resources/js/pages/admin/pawns/show.tsx) propone el avalúo por artículo y permite editar el precio con `inventario.editar`. Muestra la venta prevista y la ganancia o pérdida bruta estimada. Cada lote conserva un precio total. [TransferPawnToInventoryRequest](../app/Http/Requests/Admin/TransferPawnToInventoryRequest.php) verifica permiso e importes. [PawnController](../app/Http/Controllers/Admin/PawnController.php) entrega los precios a [PawnService](../app/Services/PawnService.php), que comprueba las prendas bajo bloqueo antes de ingresar los artículos. Se conservan avalúos, costo, contrato y caja. Ver [guía de precios](../GUIA.md#14-precio-de-venta-al-pasar-a-inventario).

Pasaron 56 pruebas de empeños, formas de pago y pantallas, además de Pint, ESLint, TypeScript y compilación. [PawnServiceTest](../tests/Feature/Lending/PawnServiceTest.php) cubre precios distintos, datos incompletos, importes inválidos, prendas ajenas y permisos. En Chrome se revisaron la edición, el reinicio al cancelar, las estimaciones y la vista sin permiso con datos ficticios. No se cerraron empeños reales.

### Empeños · Pasar a inventario

La [ficha](../resources/js/pages/admin/pawns/show.tsx) muestra «Pasar a inventario». El diálogo identifica el empeño, el cliente y las prendas con sus cantidades y fotos disponibles. Distingue el costo de ingreso (capital pendiente) del precio inicial de venta (avalúo). Permite revisar el contrato emitido y advierte que el cierre impide rescatar las prendas y no registra un cobro.

El [listado](../resources/js/pages/admin/pawns/index.tsx), los [filtros](../app/Http/Controllers/Admin/PawnController.php) y los [reportes](../app/Http/Controllers/Admin/ReportController.php) usan «Para inventario». Se actualizaron las etiquetas de estado, permisos, categorías e inventario. Se mantienen el permiso interno `empenos.adjudicar`, el plazo de gracia, los contratos y la operación de [PawnService](../app/Services/PawnService.php).

Pasaron 45 pruebas de empeños y pantallas, Pint, ESLint, TypeScript y la compilación. En Chrome se comprobó el diálogo con datos ficticios, una y varias prendas, en escritorio y celular con ambos temas. No se ejecutó el pase en la base local. El diálogo no compara la gracia registrada con el texto del PDF.

### Empeños · Ajuste local del plazo de gracia

Para probar la adjudicación, se redujo de 30 a 1 día la gracia de un único empeño de demostración en la base local. Se verificaron el valor guardado, la fecha calculada por [PawnService](../app/Services/PawnService.php), el filtro «Para adjudicar» y la integridad del PDF mediante su hash. El contrato original conserva los 30 días. La prenda sigue en custodia. El ajuste no cambia la categoría, los datos iniciales del proyecto ni las reglas de edición.

### Empeños · Columna Código

En el [listado](../resources/js/pages/admin/pawns/index.tsx), la primera columna se llama «Código». Los pendientes muestran los 16 caracteres en grupos de cuatro separados con margen visual. Los aprobados conservan su número `EM-`. El texto usa los tonos neutros del tema y solo el punto del estado lleva color. Se revisó la columna con datos ficticios en Chrome en ambos temas y en celular. Pasaron ESLint, TypeScript y la compilación. El cambio se limita a la presentación.

### Empeños · Lectura de la tabla

El [listado](../resources/js/pages/admin/pawns/index.tsx) agrupa la referencia con el estado y las prendas con su avalúo. Los pendientes conservan el código completo. La fecha límite incluye avisos de vencimiento y adjudicación. En celular también se ven las prendas. Se mantienen los filtros, permisos y colores de las acciones.

Pasaron TypeScript, ESLint, la compilación y la revisión automática de diseño. Se revisó la página en Chrome con datos ficticios en ambos temas, entre 340 y 1450 px. En anchos intermedios la tabla admite desplazamiento horizontal y en celulares angostos pueden acortarse los textos de los filtros. La revisión fue visual, sin operar sobre empeños reales.

### Empeños · Colores distintos para imprimir y descargar

En el [listado](../resources/js/pages/admin/pawns/index.tsx), [Imprimir](../resources/js/components/admin/lending/print-pawn-contract.tsx) pasó a verde petróleo y Descargar PDF a violeta. Ambas acciones siguen visibles a un clic. Los tonos `print` y `download` de [ActionButton](../resources/js/components/admin/common/row-actions.tsx) reemplazan al tono compartido en [app.css](../resources/css/app.css). Pasaron ESLint, TypeScript y la compilación. Se revisó una muestra de los botones en Chrome con ambos temas. La verificación fue visual y no incluyó imprimir ni descargar contratos.

### Empeños · Color de los botones del contrato

En el [listado](../resources/js/pages/admin/pawns/index.tsx), [Imprimir](../resources/js/components/admin/lending/print-pawn-contract.tsx) y Descargar PDF usan el tono `neutral` de [ActionButton](../resources/js/components/admin/common/row-actions.tsx). El [estilo](../resources/css/app.css) usa azul casi negro en el tema claro y gris claro en el oscuro. Ver, Editar y Eliminar conservan sus colores. Pasaron ESLint, TypeScript y la compilación. La revisión se limitó al código y los archivos compilados.

### Botones de acción como en Empeños

- Se unificaron los accesos a fichas en el tablero, Préstamos, Cajas, historial del cliente, Monitoreo GPS, Rendiciones y reportes con enlaces. La app del cobrador también usa los botones de color para abrir préstamos, consultar rutas, llamar e imprimir recibos.
- El ojo azul abre una ventana de consulta en movimientos de caja, rendiciones recibidas, Inventario, Rutas, tipos de préstamo, categorías de prenda, Usuarios y Roles. Las direcciones y Configuración usan el mismo estilo para editar o quitar datos según corresponda.
- Los botones reutilizan los datos y permisos existentes. No se agregaron operaciones de escritura ni migraciones.
- Se verificaron TypeScript, ESLint y la compilación de producción. En Chrome se probó la tabla de Usuarios con datos ficticios a 500 y 1320 px, con permisos de lectura y de gestión. Se comprobó la apertura del detalle, el cierre con Escape y el ancho de los botones sin desbordamiento horizontal.

### Tipografía del contrato

La [plantilla](../resources/views/pawns/contract.blade.php) usa Helvetica regular de 11 puntos, texto justificado y cláusulas en negrita sin subrayar. Se revisaron PDF de una y dos prendas en una hoja A4 y de treinta en tres páginas. Pasaron las pruebas de emisión y reconstrucción. Los PDF guardados conservan la tipografía de origen.

### Contrato privado en cuatro cláusulas

La [plantilla](../resources/views/pawns/contract.blade.php) sigue la referencia visual del usuario. Se agregó un [emblema financiero](../resources/views/pawns/emblem.blade.php) con marca de agua, número bajo el QR, texto en cursiva, prendas sin cuadrícula y firmas del deudor y del acreedor. Se mantienen los cálculos, las condiciones de gracia y los PDF anteriores. Se verificaron ejemplos de una y dos prendas en una página y de treinta en tres páginas. Pasaron las 42 pruebas de importes y empeños. Sigue pendiente la revisión legal.

### Contrato privado de préstamo con garantía prendaria

Se rediseñó la [plantilla](../resources/views/pawns/contract.blade.php) en blanco y negro, con cláusulas numeradas, tabla de prendas y bloque de firmas. [Money](../app/Support/Money.php) expresa el capital en palabras y centésimos mediante PHP Intl. Se conservaron los PDF anteriores y las reglas de cálculo. Se revisaron ejemplos ficticios de una y dos prendas en una hoja A4 y de treinta prendas en tres páginas. Pasaron las 42 pruebas de importes y empeños. La revisión fue técnica y visual. Queda pendiente la revisión legal del texto.

### Listado de empeños sin tarjetas

Se retiraron las cuatro tarjetas de resumen de [Empeños](../resources/js/pages/admin/pawns/index.tsx). Los filtros y la tabla quedan debajo del encabezado. Se conservan los filtros de vencimiento y adjudicación. Pasaron ESLint y TypeScript.

### Filtros del listado de empeños

En escritorio, [Empeños](../resources/js/pages/admin/pawns/index.tsx) agrupa estado y categoría a la izquierda del buscador mediante la opción `filtersBySearch` de [TableToolbar](../resources/js/components/admin/common/table-toolbar.tsx). El selector de cantidad sigue a la izquierda. Se mantiene la disposición móvil y la de los demás módulos. Pasaron ESLint, TypeScript y la compilación.

### Registro pendiente y aprobación de empeños

El [formulario](../resources/js/pages/admin/pawns/create.tsx) registra y edita pendientes sin caja. [PawnController](../app/Http/Controllers/Admin/PawnController.php) y [PawnService](../app/Services/PawnService.php) separan el registro del desembolso. La [ficha](../resources/js/pages/admin/pawns/show.tsx) confirma cliente, monto y caja antes de aprobar. Se conservan las fotos al editar y se genera el PDF con el responsable de aprobación. Las tareas históricas excluyen los pendientes. Ver [flujo y permisos](../GUIA.md#13-aprobación-de-empeños).

Se aplicó la [migración](../database/migrations/2026_12_13_040817_add_approval_to_pawns_table.php) y se sincronizó el catálogo en MySQL local. Se conservaron los cuatro contratos existentes y su numeración. Las asignaciones de roles existentes se conservan al sincronizar. En instalaciones nuevas, Administrador tiene las tres acciones y Cajero puede editar y aprobar.

Pasaron 179 pruebas, incluidas las de [aprobación, caja, edición, conservación de imágenes y borrado lógico](../tests/Feature/Lending/PawnServiceTest.php), además de Pint, ESLint, TypeScript y la compilación. Se comprobó en Chrome con datos simulados la ficha con y sin caja, la confirmación y el formulario de edición. No se realizaron desembolsos en la base local.

### Contrato de empeño compacto

Se reorganizó la [plantilla A4](../resources/views/pawns/contract.blade.php) con datos del cliente en una fila, resumen de importes y fechas, detalle de garantías en columnas y espacio para dos firmas. Se conservan las cláusulas y los PDF emitidos. Se revisó un ejemplo de dos artículos en una página y otro de treinta con encabezados repetidos. Pasaron las 36 pruebas de empeños.

### Acciones del listado de empeños

El [listado](../resources/js/pages/admin/pawns/index.tsx) incorpora tres botones por fila para ver la ficha, imprimir y descargar el contrato. Usa los botones de acción del sistema y comparte la [impresión](../resources/js/components/admin/lending/print-pawn-contract.tsx) con la ficha. El botón rojo descarga el PDF. Se mantienen los permisos del módulo.

Pasaron TypeScript, ESLint y la compilación del frontend. Queda sin comprobar la impresión física.

## 12/12/2026

### Contrato PDF común a todas las prendas

[PawnService](../app/Services/PawnService.php) emite el contrato al registrar el desembolso mediante [PawnContractService](../app/Services/PawnContractService.php). Se agregaron la [plantilla A4](../resources/views/pawns/contract.blade.php), la sucursal opcional en Configuración, la consulta protegida y los botones en la ficha. El nombre de empresa se toma de `APP_NAME`. Ver [uso e instalación](../GUIA.md#12-contrato-único-de-empeño).

Se migró MySQL local y se reconstruyeron cuatro contratos. La segunda ejecución generó cero. Se verificaron las cuatro huellas y los totales de caja. El almacenamiento rechazó la lectura de dos fotografías históricas. Los documentos afectados indican su ausencia.

Pasaron las 177 pruebas, incluidas las de [prendas mixtas, archivos históricos, permisos, conservación tras un pago y reversión del alta](../tests/Feature/Lending/PawnServiceTest.php). Se revisó visualmente un PDF de prueba y pasaron TypeScript, ESLint y la compilación. Falta validar el texto con asesoría legal y probar la impresión física.

### Selección de meses y rescate desde la ficha

La [ficha del empeño](../resources/js/pages/admin/pawns/show.tsx) separa intereses pendientes y pagados. Permite seleccionar meses consecutivos desde el más antiguo, revisar el subtotal, abonar capital, adelantar o rescatar todas las prendas. El rescate incluye toda la deuda independientemente de la selección. Ver la [guía de cobro](../GUIA.md#cómo-cobrar-desde-la-ficha).

[PawnController](../app/Http/Controllers/Admin/PawnController.php) valida la cobertura y el saldo enviados por la ficha. [PawnService](../app/Services/PawnService.php) comprueba ambos bajo bloqueo para impedir que una selección antigua cobre meses distintos. Sigue [pendiente el rescate de una sola prenda](pendientes/rescate-parcial-de-prendas.md) en contratos con varias.

Pasaron las 63 pruebas de préstamos y empeños, incluido el [cobro repetido y rescate del saldo](../tests/Feature/Lending/PawnServiceTest.php), TypeScript, ESLint y la compilación. En Chrome se verificaron selección, subtotal y diálogo de rescate con datos simulados en formato móvil. No se hicieron cobros reales.

### Cálculo de intereses de empeños

Se implementaron los [cortes mensuales desde el desembolso](../GUIA.md#11-interés-mensual-de-empeños) en [PawnInterestSchedule](../app/Services/PawnInterestSchedule.php). [PawnService](../app/Services/PawnService.php) registra períodos, vincula pagos y mantiene la fecha original al renovar. La [ficha](../resources/js/pages/admin/pawns/show.tsx) muestra cada mes y su recibo, permite adelantar intereses y señala el primer día posterior a la gracia para adjudicar.

Se aplicó la migración de `pawn_interests` en MySQL local. La carga histórica y una segunda ejecución dejaron 6 períodos en 4 empeños, con iguales totales de pagos y caja. La [tarea diaria](../routes/console.php) requiere el programador de Laravel. Ver instrucciones y zona horaria en la guía.

Pasaron 173 pruebas, incluidas las de [empeños](../tests/Feature/Lending/PawnServiceTest.php) para fin de mes, año bisiesto, adelantos, amortización, cierres e importación. También pasaron TypeScript, ESLint y la compilación del frontend.

### Códigos públicos compartidos

La tabla `code` guarda un código alfanumérico de 16 caracteres por registro. Hay dos índices únicos. Uno protege el valor de `code` en todo el sistema y el otro limita cada par `codeable_type` y `codeable_id` a una sola fila. La tabla conserva la auditoría y el borrado lógico.

Se integraron clientes, préstamos, cobros de préstamos, empeños, pagos de empeños, cajas, rendiciones, artículos de inventario y ventas. El código corto del cliente y los números de contrato y recibo se mantienen separados.

**Cómo usarlo en otro módulo**

1. Conservá `Auditable` y agregá el trait [HasPublicCode](../app/Models/Concerns/HasPublicCode.php) al modelo. La tabla del módulo solo necesita su clave primaria y las columnas habituales de auditoría. El código vive en la tabla central.
2. Creá registros con Eloquent para que se guarden el registro y su código en una transacción. Si el módulo ya tiene datos, migrá los códigos existentes antes de cambiar sus rutas. Para importaciones sin código por SQL, incluí el módulo en [CodeSeeder](../database/seeders/CodeSeeder.php).
3. Usá rutas con nombre y mantené los permisos de cada módulo. React recibe `code` y el modelo oculta su ID y la relación interna.
4. Probá que un código de otro módulo devuelva 404 y que al restaurar un registro vuelva a funcionar su URL original.

```php
$url = route('admin.customers.show', $customer);
$customer = Customer::wherePublicCode($code)->firstOrFail();
$rules = ['customer' => ['required', 'string', Customer::publicCodeRule()]];
```

El modelo [Code](../app/Models/Code.php) permite consultar al propietario mediante `$code->codeable`. El borrado lógico del propietario conserva el código reservado. Si se cambia el nombre o el espacio de nombres de un modelo, hay que migrar también su tipo polimórfico.

**Migración y comprobaciones**

- La [migración](../database/migrations/2026_12_13_025100_create_code_table.php) detecta duplicados, copia códigos e historial y verifica las asociaciones antes de retirar las columnas antiguas. En otro entorno, respaldá la base y aplicá las migraciones pendientes junto con el código de la aplicación.
- En MySQL local se verificaron las 306 asociaciones antes y después. Coincidieron las huellas de los pares ID y código de los nueve módulos. No hace falta volver a migrar esa base.
- En una copia independiente de SQLite se comprobó la migración y su reversión con 307 códigos. También se probó una instalación vacía con datos de demostración.
- [PublicCodeTest](../tests/Feature/PublicCodeTest.php) cubre separación entre módulos, unicidad, restauración e importaciones. La suite completa pasó con 166 pruebas y 1.441 aserciones en SQLite en memoria.

### Registro de empeños

En `/admin/pawns`, el [controlador](../app/Http/Controllers/Admin/PawnController.php) valida que el cliente esté activo. El [servicio](../app/Services/PawnService.php) compara el total confirmado con la suma de los montos por prenda y vuelve a consultar la caja dentro de la transacción.

| Prenda de prueba | Avalúo total | Prestado | Tasa mensual | Interés mensual |
|---|---:|---:|---:|---:|
| Celular | Bs 500 | Bs 300 | 10 % | Bs 30 |
| Dos anillos | Bs 640 | Bs 512 | 8 % | Bs 40,96 |
| **Total** | **Bs 1.140** | **Bs 812** | | **Bs 70,96** |

El formulario multiplica peso y avalúo unitarios por cantidad. El monto prestado ya corresponde a toda la fila. En la prueba, la caja pasó de Bs 10.000 a Bs 9.188 con una única salida. La fecha del contrato determina los vencimientos y la salida de caja se registra cuando se carga la operación.

- Si falta efectivo, se rechaza el desembolso antes de subir las fotos. Si [falla la escritura](../app/Http/Controllers/StorageController.php), se revierten los cambios en la base. La transacción de la base no revierte archivos que ya se hayan escrito.
- El listado incluye el séptimo día en los vencimientos próximos. La vista de gracia excluye los contratos que ya se pueden adjudicar.
- La adjudicación vuelve a consultar y bloquear el contrato antes de crear inventario. Se probó una segunda solicitud con datos desactualizados.
- [PawnServiceTest](../tests/Feature/Lending/PawnServiceTest.php) verifica el alta por HTTP, los datos de las prendas, la foto con almacenamiento simulado, la auditoría y la caja. Queda por verificar el flujo visual completo con sesión iniciada.

**Pendiente** · [Rescate parcial de prendas](pendientes/rescate-parcial-de-prendas.md). Los contratos antiguos pueden tener `loan_amount` vacío. No se les asignó un reparto retroactivo.

### Campos numéricos

El [Input compartido](../resources/js/components/ui/input.tsx) quita el foco al girar la rueda sobre un campo numérico. Esto evita cambios involuntarios mientras se desplaza la página. Para seguir escribiendo se vuelve a seleccionar el campo.

Se verificó en Chrome con el componente aislado. El valor permaneció en 35,5 al desplazar la página en ambas direcciones. También pasaron TypeScript y ESLint.

### Hallazgos pendientes de la revisión general

- **Acceso** · Revisar registro público, datos visibles en el panel, sesiones de cuentas desactivadas y alcance del cobrador en la administración.
- **Caja y reportes** · Separar renovaciones de cobros efectivos, conciliar QR de préstamos y probar movimientos simultáneos con el cierre de caja.
- **Préstamos** · Revisar la mora en la vista previa de renovación, los saldos de recibos reimpresos, las visitas tras anular cobros y los cronogramas con cuotas de cero.
- **Operación** · Verificar el corte diario en horario de Bolivia. Revisar antes de publicar cambios que el archivo SQLite local `prestamos` quede fuera del repositorio.
