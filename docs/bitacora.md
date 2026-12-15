# Bitácora de Préstamos

[Guía del proyecto](../GUIA.md) · [Pendientes](pendientes/)

Cada entrada registra el comportamiento que cambió, cómo se comprobó y qué queda por revisar. Las entradas más recientes van primero.

## 14/12/2026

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
