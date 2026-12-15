# Guía del proyecto (para empezar desde cero)

Esta guía explica **cómo está armado el panel**, **dónde está cada cosa** y **cómo agregar una pantalla nueva**.
Léela en orden la primera vez.

Consultá la [bitácora del sistema](docs/bitacora.md) para ver los cambios por módulo, las pruebas y los pendientes.

---

## 1. Las 4 piezas del proyecto

| Pieza | Qué hace | Dónde vive |
|---|---|---|
| **Laravel** (PHP) | El "cerebro": rutas, base de datos, login, permisos, validaciones. | `app/`, `routes/`, `database/` |
| **React** (TypeScript) | La "cara": lo que el usuario ve y toca en el navegador. | `resources/js/` |
| **Inertia** | El "puente": Laravel le pasa datos a React **sin que tengas que crear una API**. | (está en ambos lados) |
| **Tailwind CSS** | Los estilos. En vez de escribir CSS, pones clases como `p-4`, `rounded-xl`, `text-cyan-500`. | `resources/css/app.css` + `className="..."` |

> **TypeScript** = JavaScript con "tipos". Los archivos `.tsx` son componentes React escritos en TypeScript.
> Los tipos te avisan errores antes de abrir el navegador (ej: escribir `user.nmae` en vez de `user.name`).

---

## 2. Cómo viaja una página (lo más importante)

Cuando entras a `http://127.0.0.1:8000/dashboard` pasa esto:

```
 Navegador                 Laravel (PHP)                                  React (TSX)
 ─────────                 ─────────────                                  ───────────
 /dashboard  ──►  1. routes/admin.php
                     Route::get('dashboard', DashboardController::class)
                                │
                                ▼
                  2. app/Http/Controllers/Admin/DashboardController.php
                     consulta la base de datos y hace:
                     Inertia::render('admin/dashboard', [ 'stats' => ..., ... ])
                                │   "admin/dashboard" = ruta del archivo de la página
                                ▼
                                                              3. resources/js/pages/admin/dashboard.tsx
                                                                 recibe esos datos como "props":
                                                                 function Dashboard({ stats, ... })
                                                                 y dibuja la pantalla.
```

**Regla de oro:** `Inertia::render('admin/users/index', ...)` abre el archivo `resources/js/pages/admin/users/index.tsx`.

---

## 3. Mapa de carpetas

El panel interno vive en `admin`. La aplicación móvil del cobrador usa `field`. Comparten autenticación, servicios de negocio y componentes básicos. La raíz del sitio redirige al tablero.

### Backend (Laravel)

```text
app/
├── Console/
│   └── Commands/
│       ├── GeneratePawnContracts.php             → reconstrucción de contratos históricos
│       ├── RefreshLateFees.php                   → actualización de la mora de préstamos
│       ├── RefreshPawnInterests.php              → generación de períodos mensuales de empeños
│       └── SyncPermissions.php                   → sincronización del catálogo de permisos
├── Enums/
│   ├── AddressType.php                           → clases de dirección del cliente
│   ├── CashMovementType.php                      → conceptos de entrada y salida de caja
│   ├── CashRegisterStatus.php                    → estados de apertura y cierre
│   ├── Concerns/
│   │   └── HasOptions.php                        → opciones de los enumerados para selectores
│   ├── InventoryOrigin.php                       → origen Empeño o Manual y color de etiqueta
│   ├── InventoryStatus.php                       → disponibilidad o venta del artículo
│   ├── LateFeeType.php                           → mora fija, porcentual o sin mora
│   ├── LoanStatus.php                            → estados y colores del préstamo
│   ├── PawnCategoryKind.php                      → clase de prenda y campos específicos
│   ├── PawnItemStatus.php                        → estado de custodia de la prenda
│   ├── PawnPaymentType.php                       → tipo de cobro del empeño
│   ├── PawnStatus.php                            → estados y colores del empeño
│   ├── PaymentFrequency.php                      → frecuencia de cuotas y avance de fechas
│   ├── PaymentMethod.php                         → efectivo, QR o mixto
│   └── VisitResult.php                           → resultado y color de la visita
├── Http/
│   ├── Controllers/
│   │   ├── Admin/
│   │   │   ├── CashRegisterController.php        → consulta, apertura, movimientos y cierre de cajas
│   │   │   ├── CollectionRouteController.php     → zonas de cobranza y responsables
│   │   │   ├── CustomerAddressController.php     → altas, cambios y bajas de direcciones
│   │   │   ├── CustomerController.php            → lista, búsqueda, ficha y registro de clientes
│   │   │   ├── DashboardController.php           → indicadores de cartera, mora, caja y cobranza
│   │   │   ├── ExampleController.php             → productos y ventas de demostración
│   │   │   ├── InventoryController.php           → listado, precios, registro y baja manual
│   │   │   ├── LoanAttachmentController.php      → subir, ver, descargar y quitar adjuntos del préstamo
│   │   │   ├── LoanController.php                → cotización, solicitud, aprobación, desembolso, pagos y recibos
│   │   │   ├── LoanProductController.php         → tipos de préstamo y condiciones
│   │   │   ├── MonitorController.php             → ubicaciones y actividad de cobradores
│   │   │   ├── PawnCategoryController.php        → categorías de prenda y sus parámetros
│   │   │   ├── PawnController.php                → pendientes, aprobación, contrato, cobros, ajustes y adjudicación
│   │   │   ├── ReportController.php              → informes por período y exportación CSV
│   │   │   ├── RoleController.php                → roles y asignación de permisos
│   │   │   ├── SaleController.php                → punto de venta, búsquedas, cobro, historial y recibos
│   │   │   ├── SettingController.php             → configuración de la empresa, metales y feriados
│   │   │   ├── Settings/
│   │   │   │   ├── PasswordController.php        → cambio de contraseña de la cuenta
│   │   │   │   └── ProfileController.php         → consulta y edición del perfil
│   │   │   ├── SettlementController.php          → consulta y recepción de rendiciones
│   │   │   └── UserController.php                → cuentas, activación y permisos de gestión
│   │   ├── Auth/
│   │   │   └── …                                 → autenticación, registro y recuperación de acceso
│   │   ├── Controller.php                        → paginación y guardado común de imágenes
│   │   ├── Field/
│   │   │   └── CollectorController.php           → ruta móvil, GPS, visitas, cobros y recibos
│   │   └── StorageController.php                 → procesamiento y almacenamiento de fotos
│   ├── Middleware/
│   │   └── HandleInertiaRequests.php             → usuario, permisos y avisos compartidos con React
│   └── Requests/
│       ├── Admin/
│       │   ├── AdjustPawnInterestRequest.php     → período, importe y motivo del ajuste
│       │   ├── CustomerRequest.php               → identidad, contacto y foto del cliente
│       │   ├── InventoryItemRequest.php          → categoría activa, importes, cantidad y foto
│       │   ├── LoanProductRequest.php            → condiciones del tipo de préstamo
│       │   ├── PawnCategoryRequest.php           → datos y parámetros de la categoría
│       │   ├── RoleRequest.php                   → nombre y permisos válidos del rol
│       │   ├── Settings/
│       │   │   └── ProfileUpdateRequest.php      → datos del perfil personal
│       │   ├── StoreUserRequest.php              → alta de una cuenta
│       │   ├── TransferPawnToInventoryRequest.php → precios de las prendas al adjudicar
│       │   └── UpdateUserRequest.php             → cambios de cuenta y restricciones de rol
│       └── Auth/
│           └── LoginRequest.php                  → credenciales, estado y último acceso
├── Models/
│   ├── CashMovement.php                          → entrada o salida de caja con su origen
│   ├── CashRegister.php                          → caja de un usuario, estado y saldos
│   ├── Code.php                                  → identificador público polimórfico
│   ├── CollectionRoute.php                       → zona y cobrador asignado
│   ├── CollectionVisit.php                       → visita al cliente y resultado
│   ├── CollectorLocation.php                     → posición comunicada por el cobrador
│   ├── CollectorSettlement.php                   → rendición del efectivo cobrado
│   ├── Concerns/
│   │   ├── Auditable.php                         → registro del autor, baja lógica y restauración
│   │   ├── HasPaymentSplit.php                   → lectura de importes en efectivo y QR
│   │   └── HasPublicCode.php                     → generación y resolución del código público
│   ├── Customer.php                              → identidad, contacto y operaciones del cliente
│   ├── CustomerAddress.php                       → lugar de visita con ubicación y referencias
│   ├── Holiday.php                               → día excluible del calendario de cobro
│   ├── InventoryItem.php                         → unidad o lote a la venta con origen y precio
│   ├── Loan.php                                  → capital, saldo y estado del préstamo
│   ├── LoanAttachment.php                        → foto o PDF adjunto al préstamo, en disco privado
│   ├── LoanInstallment.php                       → cuota, vencimiento, mora y pagos acumulados
│   ├── LoanPayment.php                           → recibo de cobro de un préstamo
│   ├── LoanPaymentAllocation.php                 → distribución del pago entre cuotas
│   ├── LoanProduct.php                           → condiciones de un tipo de préstamo
│   ├── Pawn.php                                  → contrato de empeño, capital y estado
│   ├── PawnCategory.php                          → categoría, tasas y características de la prenda
│   ├── PawnContract.php                          → archivo histórico del contrato emitido
│   ├── PawnInterest.php                          → período mensual de interés por empeño
│   ├── PawnInterestAdjustment.php                → cambio de interés con motivo y responsable
│   ├── PawnItem.php                              → prenda recibida, avalúo, foto y custodia
│   ├── PawnPayment.php                           → cobro de interés o rescate
│   ├── Permission.php                            → permiso de Spatie con auditoría
│   ├── Role.php                                  → rol de Spatie con auditoría
│   ├── Sale.php                                  → comprador, total, descuento y forma de pago
│   ├── SaleItem.php                              → artículo y precio al momento de la venta
│   ├── Sequence.php                              → numeración correlativa por documento
│   ├── Setting.php                               → parámetros vigentes del negocio
│   └── User.php                                  → cuenta, autenticación y roles
├── Policies/
│   └── UserPolicy.php                            → protección de la propia cuenta y del Super Admin
├── Providers/
│   └── AppServiceProvider.php                    → acceso del Super Admin y columnas de auditoría
├── Services/
│   ├── CashRegisterService.php                   → apertura, pagos, saldos por medio y arqueo
│   ├── InventoryService.php                      → registro por unidad, edición y baja bajo bloqueo
│   ├── LoanAttachmentService.php                 → validación, guardado privado y baja lógica de adjuntos
│   ├── LoanCalculator.php                        → cotización, reparto y vencimientos de cuotas
│   ├── LoanService.php                           → ciclo del préstamo, mora, cobros y anulaciones
│   ├── PawnContractService.php                   → emisión del contrato PDF y miniaturas
│   ├── PawnInterestSchedule.php                  → cortes mensuales, generación y saldo de intereses
│   ├── PawnService.php                           → aprobación, custodia, intereses, rescate y adjudicación
│   ├── SaleService.php                           → control del carrito y cobro transaccional
│   └── SettlementService.php                     → efectivo pendiente y rendición en caja
└── Support/
    ├── ExampleData.php                           → datos para las pantallas de ejemplo
    ├── Geo.php                                   → distancias y punto más cercano
    ├── Money.php                                 → centavos, formato en Bs e importes en literal
    ├── PaymentSplit.php                          → validación y desglose de efectivo y QR
    ├── PermissionCatalog.php                     → lectura del catálogo y matriz de permisos
    ├── SalePrice.php                             → validación del precio entero y sugerencia por avalúo
    ├── UploadLimits.php                          → topes de subida en reglas, mensajes y pantallas (§20)
    └── Weekdays.php                              → días de la semana para la cobranza
```

### Rutas y configuración

```text
routes/
├── admin.php                                     → rutas del panel y permisos por operación
├── auth.php                                      → ingreso, registro, verificación y recuperación de cuenta
├── console.php                                   → tareas diarias de mora e intereses
├── field.php                                     → aplicación móvil del cobrador y ubicación
└── web.php                                       → redirección inicial y carga de rutas web
```

```text
bootstrap/app.php              → rutas, middleware y páginas de error
config/inertia.php             → ubicación de las páginas Inertia
config/roles.php               → catálogo de permisos y roles iniciales (§8)
config/filesystems.php         → discos; FILESYSTEM_DISK define dónde se guarda todo
config/uploads.php             → tope de subida desde UPLOAD_MAX_MB (§20)
config/permission.php          → modelos y opciones de Spatie
database/migrations/           → estructura y migraciones de datos
database/seeders/              → carga inicial y datos de ejemplo
lang/es/                       → mensajes en español
```

### Frontend (React) — `resources/js/`

```text
resources/js/
├── app.tsx                                       → inicio de React e Inertia
├── components/
│   ├── admin/
│   │   ├── common/
│   │   │   ├── confirm-dialog.tsx                → confirmación de acciones y solicitud de motivo
│   │   │   ├── country-flag.tsx                  → bandera del país
│   │   │   ├── data-table.tsx                    → tablas que se adaptan a tarjetas y detalle de campos
│   │   │   ├── errors-alert.tsx                  → errores de operación y aviso de caja cerrada
│   │   │   ├── field.tsx                         → etiqueta, ayuda, validación e interruptor
│   │   │   ├── google-map.tsx                    → mapa base de Google
│   │   │   ├── heading-small.tsx                 → título de subsección
│   │   │   ├── location-picker.tsx               → selección de ubicación en el mapa
│   │   │   ├── page-header.tsx                   → título y acciones de una pantalla
│   │   │   ├── payment-method-field.tsx          → medio de pago y distribución del importe
│   │   │   ├── phone-input.tsx                   → teléfono y prefijo internacional
│   │   │   ├── points-map.tsx                    → mapa con varios marcadores
│   │   │   ├── role-colors.ts                    → colores por rol para gráficos
│   │   │   ├── row-actions.tsx                   → acciones y detalle de una fila
│   │   │   ├── segmented.tsx                     → opciones en botones agrupados
│   │   │   ├── simple-select.tsx                 → selector de opciones y filtro general
│   │   │   ├── stat-card.tsx                     → indicadores en tarjetas
│   │   │   ├── table-toolbar.tsx                 → buscador, filtros y tamaño de página
│   │   │   ├── tone-badge.tsx                    → etiqueta de color para estados y origen
│   │   │   └── user-badges.tsx                   → insignias de rol y estado de la cuenta
│   │   ├── customers/
│   │   │   ├── customer-avatar.tsx               → foto o iniciales del cliente
│   │   │   ├── customer-detail-dialog.tsx        → ventana de consulta de cliente
│   │   │   ├── customer-form-dialog.tsx          → formulario de alta y edición
│   │   │   ├── customer-photo-field.tsx          → cámara, archivo y vista previa para clientes e inventario
│   │   │   └── customer-row-detail.tsx           → información ampliada de una fila de cliente
│   │   ├── dashboard/
│   │   │   ├── collection-chart.tsx              → serie diaria de cobranza
│   │   │   ├── panel.tsx                         → contenedor con cabecera para bloques del panel
│   │   │   ├── recent-users.tsx                  → listado de usuarios recientes
│   │   │   ├── registrations-chart.tsx           → gráfico de registros
│   │   │   ├── roles-donut.tsx                   → gráfico circular por rol
│   │   │   └── stat-card.tsx                     → indicador del tablero
│   │   ├── examples/
│   │   │   ├── data.ts                           → datos de demostración
│   │   │   └── example-parts.tsx                 → componentes de apoyo de los ejemplos
│   │   ├── layout/
│   │   │   ├── admin-header.tsx                  → barra superior del panel
│   │   │   ├── admin-sidebar.tsx                 → menú lateral
│   │   │   ├── breadcrumbs.tsx                   → ruta de navegación
│   │   │   ├── command-menu.tsx                  → buscador de acciones con Ctrl+K
│   │   │   ├── nav-main.tsx                      → enlaces principales
│   │   │   ├── nav-user.tsx                      → acceso al menú de cuenta
│   │   │   ├── navigation.ts                     → secciones, rutas y permisos del menú
│   │   │   ├── user-info.tsx                     → identidad del usuario
│   │   │   └── user-menu-content.tsx             → opciones personales y salida
│   │   ├── lending/
│   │   │   ├── attachment-picker.tsx             → selección de una foto o PDF para la solicitud
│   │   │   ├── customer-picker.tsx               → buscador y selección de cliente
│   │   │   ├── denomination-counter.tsx          → conteo de efectivo por denominación
│   │   │   ├── installments-table.tsx            → detalle del calendario de cuotas
│   │   │   ├── kind-icon.tsx                     → ícono según la clase de prenda
│   │   │   ├── loan-attachments.tsx              → panel de archivos en la ficha del préstamo
│   │   │   ├── loan-request-confirm.tsx          → resumen detallado antes de registrar la solicitud
│   │   │   ├── manual-inventory-dialog.tsx       → alta y edición manual con foto y margen por unidad
│   │   │   ├── map-helpers.ts                    → marcadores de lugares, cobros y visitas
│   │   │   ├── pawn-interest-adjustment.tsx      → formulario de ajuste mensual de interés
│   │   │   ├── pawn-item-row.tsx                 → datos y foto de una prenda
│   │   │   ├── pay-loan-dialog.tsx               → cobro de préstamo
│   │   │   ├── print-pawn-contract.tsx           → apertura e impresión del contrato
│   │   │   ├── progress-bar.tsx                  → barra de avance
│   │   │   ├── route-tag.tsx                     → etiqueta de zona de cobranza
│   │   │   ├── sale-price-field.tsx              → precio en bolivianos enteros
│   │   │   └── weekday-picker.tsx                → días habilitados para cobrar
│   │   ├── roles/
│   │   │   ├── delete-role-dialog.tsx            → confirmación de baja de rol
│   │   │   └── permission-matrix.tsx             → casillas de permisos por módulo y acción
│   │   ├── sales/
│   │   │   ├── cart.tsx                          → resultados y líneas del carrito con origen y precio
│   │   │   ├── checkout.tsx                      → comprador, descuento y confirmación de venta
│   │   │   ├── payment-fields.tsx                → medio de pago, importes y vuelto
│   │   │   ├── sale-done-banner.tsx              → aviso de cobro y acceso al recibo
│   │   │   └── search-picker.tsx                 → búsqueda de artículos o clientes con teclado
│   │   ├── settings/
│   │   │   └── appearance-tabs.tsx               → selección del tema visual
│   │   └── users/
│   │       ├── delete-user-dialog.tsx            → confirmación de baja de cuenta
│   │       ├── sort-header.tsx                   → encabezado con ordenamiento
│   │       ├── user-form-dialog.tsx              → alta y edición de cuenta
│   │       ├── users-table.tsx                   → filas y acciones de usuarios
│   │       └── users-toolbar.tsx                 → búsqueda y filtros de usuarios
│   ├── shared/
│   │   └── …                                     → logo, paginación, avisos y campos compartidos
│   └── ui/
│       └── …                                     → controles básicos como Button, Dialog, Input y Select
├── hooks/
│   ├── use-can.ts                                → consulta de permisos en pantalla
│   ├── use-filters.ts                            → filtros y paginación en la URL
│   └── use-upload-limits.ts                      → tope de subida para avisar antes de enviar
├── layouts/
│   ├── admin/
│   │   ├── admin-layout.tsx                      → marco del panel interno
│   │   └── settings-layout.tsx                   → navegación de ajustes personales
│   ├── auth/
│   │   └── auth-layout.tsx                       → marco de autenticación
│   └── field/
│       └── field-layout.tsx                      → marco móvil para cobranza
├── lib/
│   ├── format.ts                                 → fechas y textos de presentación
│   ├── google-maps.ts                            → carga de mapas
│   ├── money.ts                                  → formato de Bs y suma en centavos
│   ├── storage.ts                                → direcciones de fotos almacenadas
│   └── utils.ts                                  → combinación de clases CSS
├── pages/
│   ├── admin/
│   │   ├── cash/
│   │   │   ├── index.tsx                         → listado y apertura de cajas
│   │   │   └── show.tsx                          → saldos, movimientos y cierre de una caja
│   │   ├── catalogs/
│   │   │   ├── loan-products.tsx                 → gestión de tipos de préstamo
│   │   │   └── pawn-categories.tsx               → gestión de categorías y características de prendas
│   │   ├── configuration/
│   │   │   └── index.tsx                         → empresa, precios de metales y feriados
│   │   ├── customers/
│   │   │   ├── index.tsx                         → búsqueda y mantenimiento de clientes
│   │   │   └── show.tsx                          → ficha, direcciones, mapa y operaciones del cliente
│   │   ├── dashboard.tsx                         → resumen de cartera, caja, cobranza y empeños
│   │   ├── examples/
│   │   │   ├── components.tsx                    → muestrario de componentes
│   │   │   ├── form.tsx                          → formulario de demostración
│   │   │   ├── products.tsx                      → catálogo de productos de ejemplo
│   │   │   ├── sales.tsx                         → ventas de demostración
│   │   │   └── tasks.tsx                         → tareas de ejemplo
│   │   ├── inventory/
│   │   │   └── index.tsx                         → origen, filtros, alta manual, precios, bajas y selección para venta
│   │   ├── loans/
│   │   │   ├── create.tsx                        → fecha, cotización, resumen, solicitud y archivos del préstamo
│   │   │   ├── index.tsx                         → cartera y filtros de préstamos
│   │   │   └── show.tsx                          → cuotas, cobros, visitas, archivos y decisiones sobre el préstamo
│   │   ├── monitor/
│   │   │   └── index.tsx                         → mapa y actividad de cobradores
│   │   ├── pawns/
│   │   │   ├── create.tsx                        → registro y edición de empeños pendientes
│   │   │   ├── index.tsx                         → búsqueda por estado y pases a inventario
│   │   │   └── show.tsx                          → aprobación, contrato, intereses, rescate y adjudicación
│   │   ├── receipt.tsx                           → vista imprimible de recibos
│   │   ├── reports/
│   │   │   └── index.tsx                         → consulta y exportación de informes
│   │   ├── roles/
│   │   │   ├── form.tsx                          → alta y edición de roles
│   │   │   └── index.tsx                         → listado y baja de roles
│   │   ├── routes/
│   │   │   └── index.tsx                         → zonas y asignación de cobradores
│   │   ├── sales/
│   │   │   ├── index.tsx                         → historial de ventas y acceso a recibos
│   │   │   └── pos.tsx                           → búsqueda, carrito y cobro en el punto de venta
│   │   ├── settings/
│   │   │   ├── appearance.tsx                    → preferencias de tema
│   │   │   ├── password.tsx                      → cambio de contraseña
│   │   │   └── profile.tsx                       → edición del perfil
│   │   ├── settlements/
│   │   │   └── index.tsx                         → efectivo pendiente y recepción de rendiciones
│   │   └── users/
│   │       └── index.tsx                         → administración de cuentas del panel
│   ├── auth/
│   │   └── …                                     → ingreso, registro y recuperación de acceso
│   ├── error.tsx                                 → página de error compartida
│   └── field/
│       ├── index.tsx                             → recorrido diario del cobrador
│       └── loan.tsx                              → ficha, visita y cobro en campo
└── types/
    ├── admin/
    │   ├── customers.ts                          → fichas y formularios de cliente
    │   ├── dashboard.ts                          → datos del tablero
    │   ├── lending.ts                            → operaciones, inventario y ventas
    │   ├── roles.ts                              → roles y permisos
    │   └── users.ts                              → administración de usuarios
    └── index.ts                                  → usuario, paginación y datos de sesión
```

### Pruebas de funcionalidad

```text
tests/Feature/
├── Admin/
│   ├── CustomerManagementTest.php                → gestión, validaciones, fotos y permisos de clientes
│   ├── ExamplePagesTest.php                      → acceso y operaciones en páginas de ejemplo
│   ├── ProfessionalFeaturesTest.php              → protección del rol, traducciones y página de error
│   ├── RolesAndPermissionsTest.php               → gestión y restricciones de roles y permisos
│   ├── Settings/
│   │   ├── PasswordUpdateTest.php                → cambio de contraseña
│   │   └── ProfileUpdateTest.php                 → actualización de perfil
│   └── UserManagementTest.php                    → administración, estado y permisos de cuentas
├── Auth/
│   ├── AuthenticationTest.php                    → ingreso y cierre de sesión
│   ├── EmailVerificationTest.php                 → verificación de correo
│   ├── PasswordConfirmationTest.php              → confirmación de contraseña
│   ├── PasswordResetTest.php                     → recuperación de contraseña
│   └── RegistrationTest.php                      → registro de cuentas
├── DashboardTest.php                             → acceso autenticado al tablero
├── ExampleTest.php                               → redirección de la página inicial
├── Lending/
│   ├── InventoryManualTest.php                   → origen, permisos, foto, auditoría, baja y venta manual
│   ├── InventorySaleTest.php                     → búsquedas, carrito, cobros, permisos e historial
│   ├── LendingScreensTest.php                    → acceso y datos de pantallas operativas
│   ├── LoanAttachmentTest.php                    → adjuntos: alta, acceso privado, tope del .env y baja lógica
│   ├── LoanServiceTest.php                       → ciclo del préstamo, cuotas, mora, cobros y caja
│   ├── MetalPricesSettingTest.php                → configuración de precios de metales
│   ├── PawnServiceTest.php                       → pendientes, contratos, intereses, pagos y adjudicación
│   └── PaymentMethodTest.php                     → formas de pago y saldos de caja
├── PublicCodeTest.php                            → unicidad, resolución y restauración de códigos
├── SeoTest.php                                   → metadatos de acceso e indexación de páginas privadas
└── SoftDeleteRuleTest.php                        → auditoría y borrado lógico en tablas y modelos
```

**¿Dónde pongo un archivo nuevo?** Pregúntate:

1. ¿Es del panel o del sitio público? → carpeta `admin/` o `public/`.
2. ¿Es una pantalla completa con URL propia? → `pages/admin/…` o `pages/public/…`
3. ¿Es una pieza que solo usa una sección? → `components/admin/<seccion>/`
4. ¿La usan el panel **y** el sitio público? → `components/shared/`
5. ¿Es una función sin diseño (cálculos, formatos)? → `lib/`

**Regla para no repetir código:** antes de crear una pieza, busca si ya existe en `components/shared/`
o `components/admin/common/`. Si vas a copiar y pegar algo, muévelo a una de esas carpetas y úsalo desde ahí.

---

## 4. Conceptos de React que vas a ver en el código

### Componente
Una función que devuelve "HTML" (se llama **JSX**). Su nombre empieza con mayúscula.

```tsx
export function Saludo() {
    return <h1 className="text-2xl font-bold">Hola</h1>;
}
```

Se usa como si fuera una etiqueta: `<Saludo />`.

### Props (datos que recibe un componente)
Como los parámetros de una función.

```tsx
export function Saludo({ nombre }: { nombre: string }) {
    return <h1>Hola, {nombre}</h1>;   // las llaves { } meten JavaScript dentro del JSX
}

<Saludo nombre="Ana" />   // → Hola, Ana
```

Ejemplo real: [`components/admin/dashboard/stat-card.tsx`](resources/js/components/admin/dashboard/stat-card.tsx) recibe una lista de indicadores (`label`, `value`, `hint`...)
y en [`pages/admin/dashboard.tsx`](resources/js/pages/admin/dashboard.tsx) se usa con 4 indicadores distintos.

### Estado (`useState`)
Datos que **cambian mientras usas la pantalla**. Cuando cambian, React vuelve a dibujar.

```tsx
const [abierto, setAbierto] = useState(false);   // valor inicial: false

<button onClick={() => setAbierto(true)}>Abrir</button>
{abierto && <p>¡Estoy abierto!</p>}             // solo se muestra si abierto es true
```

Ejemplo real: en [`pages/admin/users/index.tsx`](resources/js/pages/admin/users/index.tsx), `formOpen` controla si el modal "Nuevo usuario" está visible.

### `useEffect`
Código que se ejecuta **cuando algo cambia**. Ej: buscar 350 ms después de que dejas de escribir (está en la página de usuarios).

### Listas con `.map()`
Para repetir un elemento por cada dato:

```tsx
{users.map((user) => (
    <li key={user.id}>{user.name}</li>   // "key" es obligatorio y debe ser único
))}
```

### Hablar con Laravel desde React (Inertia)

| Quiero... | Uso |
|---|---|
| Ir a otra página | `<Link href={route('dashboard')}>Ir</Link>` |
| Enviar un formulario | `const { data, setData, post } = useForm({...}); post(route('admin.users.store'))` |
| Recargar con filtros | `router.get(route('admin.users.index'), { search: 'ana' })` |
| Leer el usuario logueado | `const { auth } = usePage<SharedData>().props;` |

`route('nombre')` usa los **nombres** de `routes/web.php` (`->name('dashboard')`), igual que en Laravel.

---

## 5. Receta: agregar una pantalla nueva (ejemplo "Reportes")

**Paso 0 — Permisos** en `config/roles.php` (sección `modules`), y luego `php artisan permissions:sync`:

```php
'reportes' => [
    'label' => 'Reportes',
    'description' => 'Resúmenes y estadísticas.',
    'actions' => ['ver', 'crear'],
],
```

**Paso 1 — Ruta** en `routes/admin.php`, dentro del grupo `auth`, pidiendo el permiso:

```php
Route::get('reportes', [ReporteController::class, 'index'])->name('reportes.index')->middleware('can:reportes.ver');
```

**Paso 2 — Controlador**: `php artisan make:controller Admin/ReporteController`

```php
public function index(): Response
{
    return Inertia::render('admin/reportes/index', [
        'total' => User::count(),
    ]);
}
```

**Paso 3 — Página** `resources/js/pages/admin/reportes/index.tsx`:

```tsx
import { PageHeader } from '@/components/admin/common/page-header';
import AdminLayout from '@/layouts/admin/admin-layout';
import { Head } from '@inertiajs/react';

export default function Reportes({ total }: { total: number }) {
    return (
        <AdminLayout breadcrumbs={[{ title: 'Reportes', href: '/reportes' }]}>
            <Head title="Reportes" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader title="Reportes" description="Resumen general del sistema" />
                <div className="surface rounded-xl p-6">Total de usuarios: {total}</div>
            </div>
        </AdminLayout>
    );
}
```

Si la pantalla necesita piezas propias, créalas en `resources/js/components/admin/reportes/`.

**Paso 4 — Menú**: agrégala en `resources/js/components/admin/layout/admin-sidebar.tsx` (lista `mainNavItems`):

```tsx
// permission: la opción solo aparece para quien lo tiene. Íconos: https://lucide.dev/icons
{ title: 'Reportes', url: '/reportes', icon: BarChart3, permission: 'reportes.ver' },
```

**Paso 5 — Rol**: entra a **Administración → Roles y permisos** y marca "Reportes" en los roles que lo deben ver.

Listo. Si `npm run dev` está corriendo, el navegador se actualiza solo.

---

## 6. Estilos y colores

- **Colores de la marca y modo claro/oscuro**: `resources/css/app.css` (bloques `:root` = claro y `.dark` = oscuro).
- **Clases propias** (también en `app.css`):

| Clase | Efecto |
|---|---|
| `surface` | tarjeta / panel: fondo, borde fino y sombra suave (se adapta a claro y oscuro) |
| `btn-brand` | botón principal azul de la marca |
| `font-display` | tipografía Roboto apenas más apretada, para títulos |
| `num` | números alineados (tablas e indicadores) |
| `nav-item` | efectos de las opciones del menú lateral |
| `btn-icon` + `btn-icon-primary` / `-success` / `-warning` / `-danger` | botón de solo ícono con color; al pasar el mouse un fondo suave crece desde el centro (acciones de tablas) |

- **Imagen de fondo del menú lateral**: `public/images/sidebar-bg.svg` (se cambia en `app.css`).
- **Logo**: guarda tu imagen en `public/images/logo.png` (ver `components/shared/app-logo.tsx`).
- `dark:` delante de una clase = solo en modo oscuro. Ej: `text-blue-700 dark:text-blue-300`.

---

## 7. Cómo está hecho "profesional" (y cómo reutilizarlo)

### Cierre de ventanas modales

Usá [DialogContent](resources/js/components/ui/dialog.tsx) para ventanas y [SheetContent](resources/js/components/ui/sheet.tsx) para paneles modales. Ambos conservan el contenido al hacer clic o tocar fuera. Mantené visible la X para poder cerrar desde el celular. Escape, Cancelar y las acciones que completan el flujo siguen disponibles según el estado del formulario. Cada pantalla puede impedir el cierre mientras guarda.

### Tamaño de los botones del panel

Usá [Button](resources/js/components/ui/button.tsx) con su tamaño predeterminado para las acciones con texto, incluidos los enlaces con `asChild`. La referencia es **Nuevo empeño**. La variable `--button-height` en [app.css](resources/css/app.css) toma los 32 px de `--spacing-control` y pasa a 44 px por debajo de 48 rem. El texto mide 13 px y los íconos 16 px. El ancho se ajusta al contenido o al espacio del formulario.

Elegí el color con `variant` y evitá redefinir la altura o el tamaño de letra en cada pantalla. Para un botón cuadrado usá `size="icon"` con una etiqueta accesible. Las acciones de tabla conservan su formato compacto.

### Acciones de los listados

En `resources/js/components/admin/common/row-actions.tsx`, agrupá los botones con `RowActions` al final de la fila, bajo la cabecera **Acciones**. Seguí el diseño de Empeños con íconos de 16 px en botones de 32 px.

- Usá `ViewLink` para abrir una ficha y `DetailAction` para consultar en una ventana los datos que ya recibió la página. Ambos muestran el ojo azul.
- Usá `ActionButton` con `tone="warning"` para editar, `success` para activar y `danger` para eliminar. Conservá los permisos, los bloqueos y la confirmación de cada operación.
- Para los contratos del listado, usá `tone="print"` para imprimir (verde petróleo) y `tone="download"` para descargar el PDF (violeta).
- Escribí una etiqueta que identifique la acción. Al enlazar a otro módulo, verificá el permiso de destino con `useCan`. Laravel valida el acceso en la ruta.

### Validación → Form Requests
Las reglas de un formulario no van en el controlador sino en su propia clase (`app/Http/Requests/`).
Si los datos están mal, Laravel responde con los errores **antes** de entrar al controlador.

```bash
php artisan make:request Admin/StoreProductoRequest
```

### Permisos → roles (Spatie) + Policies
Hay dos niveles (todo explicado en la **sección 8**):

1. **Permisos del rol** (`usuarios.editar`, `roles.ver`…): se marcan en la pantalla de Roles.
2. **Reglas que valen para todos** en `app/Policies/`. Ej: nadie puede eliminarse a sí mismo.

```php
$request->user()->can('usuarios.editar');  // ¿su rol tiene ese permiso?
$request->user()->can('delete', $user);    // pregunta a UserPolicy (permiso + reglas)
Gate::inspect('delete', $user)->message(); // el motivo si no puede
```

### REGLA DEL SISTEMA: nada se borra → eliminación lógica + quién registró / quién eliminó
En Farma360 **ningún dato se borra de la base de datos**. "Eliminar" solo marca el registro con `deleted_at`.
Además, **toda tabla** tiene estas columnas, que se llenan solas:

| Columna | Qué guarda |
|---|---|
| `registerUser_id` | id del usuario que registró el dato (null = sistema / seeder / autoregistro) |
| `registerRole` | rol que tenía ese usuario al registrarlo |
| `deleteUser_id` | id del usuario que lo eliminó |
| `deleteRole` | rol que tenía ese usuario al eliminarlo |
| `deleted_at` | fecha de eliminación (null = vigente) |

Para una tabla nueva (ej: productos) solo hay que hacer dos cosas — `php artisan make:model Producto -m` ya las trae puestas (ver `stubs/`):

```php
// 1. En la migración
Schema::create('productos', function (Blueprint $table) {
    $table->id();
    // ...columnas...
    $table->timestamps();
    $table->auditable(); // registerUser_id, registerRole, deleteUser_id, deleteRole, deleted_at
});

// 2. En el modelo
class Producto extends Model
{
    use Auditable; // App\Models\Concerns\Auditable
}
```

Y se usa normal:

```php
Producto::create([...]);      // guarda quién lo registró
$producto->delete();          // NO borra: guarda deleted_at y quién lo eliminó
$producto->restore();         // lo recupera
Producto::all();              // solo los vigentes · withTrashed() = todos · onlyTrashed() = solo eliminados
$producto->forceDelete();     // PROHIBIDO: lanza una excepción
```

**Prohibido:** `forceDelete()`, `DB::table(...)->delete()`, `truncate()` o SQL `DELETE`.
Elimina siempre registro por registro (`$modelo->delete()`): el borrado masivo `Producto::where(...)->delete()`
también es lógico pero **no** guarda quién lo eliminó.
**Ojo con los `unique`** (ej: email): un registro eliminado sigue ocupando su valor, así que no se puede volver a crear igual.
El test `tests/Feature/SoftDeleteRuleTest.php` falla si alguna tabla o modelo no cumple la regla.

### Tablas con paginación del servidor
Las tablas **nunca traen todos los registros**: Laravel devuelve solo la página que se ve
(`->paginate($this->perPage($request))`), y la búsqueda y los filtros también se hacen en la base de datos.
Así el sistema va igual de rápido con 50 registros o con 500.000.

- **"Mostrar N registros"** (10, 15, 25, 50, 100): `perPage()` en `app/Http/Controllers/Controller.php`.
  Solo acepta esos valores, así nadie puede pedir `?per_page=100000`.
- **Buscador**: busca al presionar **Enter** o tras **3 segundos** sin escribir (no con cada letra). Se cambia en `SEARCH_DELAY`.
- **Barra de arriba de la tabla** (Mostrar a la izquierda; filtros pegados al buscador a la derecha):
  `components/admin/common/table-toolbar.tsx`. Para una tabla nueva con filtros, úsala igual que en
  `pages/admin/pawns/index.tsx`: pasá `mobileFilterCount` y dale `w-44` a los selectores (`w-52` si el texto es largo).
- **Paginación de abajo** (1, 2, 3…): `components/shared/pagination.tsx`.


### Mensajes en español
`lang/es/` tiene las traducciones oficiales (paquete `laravel-lang`). Para traducir el nombre de un campo
propio en un Form Request usa `attributes()` (ej: `'role' => 'rol'`).

### Páginas de error
`resources/js/pages/error.tsx`. En **local** los errores 500 muestran el detalle técnico de Laravel (para poder arreglarlos);
en **producción** (`APP_DEBUG=false`) se muestra la página con diseño.

---

## 8. Roles y permisos

El panel asigna un rol por cuenta. Cada permiso combina el módulo y la acción con un punto, por ejemplo `inventario.crear`. El tablero y los ajustes personales están disponibles para quienes inician sesión.

### Catálogo de módulos y acciones

[El catálogo](config/roles.php) define las acciones de cada fila de la matriz. La tabla incluye todas las combinaciones disponibles.

| Módulo | Acciones |
|---|---|
| `prestamos` | `ver`, `crear`, `aprobar`, `desembolsar`, `cobrar`, `anular` |
| `empenos` | `ver`, `crear`, `editar`, `eliminar`, `aprobar`, `cobrar`, `ajustar_interes`, `adjudicar` |
| `cobranza` | `ver`, `cobrar` |
| `monitoreo` | `ver` |
| `rendiciones` | `ver`, `crear` |
| `cajas` | `ver`, `crear`, `editar`, `cerrar` |
| `inventario` | `ver`, `crear`, `editar`, `eliminar` |
| `ventas` | `ver`, `crear` |
| `reportes` | `ver`, `exportar` |
| `clientes` | `ver`, `crear`, `editar`, `eliminar` |
| `rutas` | `ver`, `crear`, `editar`, `eliminar` |
| `catalogos` | `ver`, `crear`, `editar`, `eliminar` |
| `configuracion` | `ver`, `editar` |
| `usuarios` | `ver`, `crear`, `editar`, `eliminar` |
| `roles` | `ver`, `crear`, `editar`, `eliminar` |

### Roles iniciales

| Rol | Permisos al crearse |
|---|---|
| **Super Admin** | Acceso total permanente por `Gate::before`. El rol está protegido. Solo otro Super Admin puede gestionar una cuenta de este nivel o asignar el rol. |
| **Administrador** | Todos los permisos del catálogo al crear el rol. Se pueden modificar desde el panel. |
| **Gerente** | **Préstamos** ver, crear, aprobar y anular cobros. **Empeños** ver y adjudicar. **Cajas** ver y abrir. **Inventario** ver, crear, editar y eliminar. **Reportes** ver y exportar. **Clientes y rutas** ver, crear y editar. **Monitoreo, rendiciones, ventas, catálogos, configuración y usuarios** solo ver. |
| **Cajero** | **Préstamos** ver, crear, desembolsar y cobrar. **Empeños** ver, crear, editar, aprobar y cobrar. **Rendiciones y ventas** ver y crear. **Cajas** editar y cerrar. **Inventario** solo ver. **Clientes** ver, crear y editar. |
| **Cobrador** | **Cobranza** ver y cobrar. **Clientes y préstamos** solo ver. |
| **Supervisor** | Solo `usuarios.ver`. |
| **Operador** | Sin permisos de módulos. Es el rol inicial del autorregistro (`default_role`). |

En Inventario, `inventario.crear` permite registrar y editar manuales, `inventario.editar` permite cambiar precios y `inventario.eliminar` habilita la baja manual. En Ventas, `ventas.crear` permite cobrar por el punto de venta y `ventas.ver` habilita historial y recibos.

Al actualizar la aplicación, ejecutá primero `php artisan migrate --no-interaction` para conservar la separación de permisos históricos de ventas e inventario. Para sincronizar el catálogo después de cambiarlo, usá `php artisan permissions:sync --no-interaction`. El comando crea los permisos faltantes, restaura los que regresan al catálogo y da de baja lógicamente los que salen. Crea los roles iniciales una sola vez. Las asignaciones posteriores se gestionan en **Administración → Roles y permisos**.

### Dónde se revisan los permisos

| Capa | Archivo | Qué hace |
|---|---|---|
| **Rutas** (seguridad real) | `routes/admin.php` | `->middleware('can:usuarios.ver')`: sin permiso → página 403 |
| **Reglas extra** | `app/Policies/UserPolicy.php` | no eliminarse a sí mismo, proteger al Super Admin |
| **Formularios** | `app/Http/Requests/Admin/*` | no cambiarse el propio rol, solo roles que existen |
| **Super Admin** | `app/Providers/AppServiceProvider.php` | `Gate::before`: le da todos los permisos del catálogo |
| **React** (solo esconder) | `hooks/use-can.ts` | `can('usuarios.crear')` oculta botones y opciones del menú |

> ⚠️ **Esconder un botón en React NO es seguridad.** La seguridad la ponen las rutas de Laravel.
> Siempre que agregues una ruta, ponle su `->middleware('can:...')`.

### En React

```tsx
import { useCan } from '@/hooks/use-can';

const can = useCan();
{can('usuarios.crear') && <Button>Nuevo usuario</Button>}
```

En el menú lateral y en el buscador (Ctrl+K) basta con poner `permission: 'modulo.accion'` en la opción.

### En Laravel

```php
$user->role;                         // "Supervisor"
$user->can('usuarios.editar');       // true / false
$user->syncRoles(['Operador']);      // cambiarle el rol (cada usuario tiene uno solo)
$user->isSuperAdmin();               // true / false
User::factory()->withRole('Supervisor')->create();   // en pruebas
```

---

## 9. Cómo leer los comentarios del código

Todos los archivos propios del proyecto están comentados en español con el mismo formato:

```tsx
/**
 * Arriba de cada archivo: QUÉ es y DÓNDE se usa.
 */

/** Arriba de cada función o componente: qué hace (y a veces un ejemplo de uso). */
export function RoleBadge({ role }) { ... }

// Dentro del código: POR QUÉ una línea está así.
const isEdit = user !== null;

{/* Dentro del JSX (el "HTML" de React) los comentarios van entre llaves */}
```

En PHP es igual: `/** ... */` arriba de cada clase o método y `// ...` en las líneas importantes.
Cada método de controlador dice su **ruta** (ej: `GET /admin/users`) y qué página de React abre.

**Recorrido recomendado** para entender un módulo completo (ej: usuarios):

1. `routes/admin.php` → qué URLs existen
2. `app/Http/Controllers/Admin/UserController.php` → qué datos se preparan
3. `resources/js/pages/admin/users/index.tsx` → cómo se arma la pantalla
4. `resources/js/components/admin/users/*` → cada pieza por separado

> `components/ui/` no está comentado porque es una librería (shadcn/ui). Lee su [README](resources/js/components/ui/README.md).

---

## 10. Comandos del día a día

```bash
composer dev               # levanta TODO (Laravel + Vite + logs) → http://127.0.0.1:8000
                           # ⚠️ en tu PC el 8000 lo usa otra app (SIAT): usa en su lugar
                           #    php artisan serve --port=8077   y en otra terminal   npm run dev
npm run build              # compila el frontend para producción
php artisan test           # corre las pruebas
php artisan migrate --seed # crea tablas + roles + admin@admin.com / password (Super Admin)
php artisan permissions:sync # después de cambiar config/roles.php (módulos y acciones)
npx tsc --noEmit           # revisa errores de TypeScript
npm run format             # ordena el formato del código (Prettier)
```

> ⚠️ Antes de subir a producción cambia la contraseña de `admin@admin.com`.

## 11. Interés mensual de empeños

El plazo se cuenta desde la **Fecha del empeño** elegida al registrar. Mientras el empeño está pendiente, el formulario muestra el total estimado al vencimiento inicial y todavía no se generan intereses. Al aprobar se crean todos los períodos iniciados hasta ese día, incluso si el plazo ya venció. Consultá el [flujo de aprobación](#13-aprobación-de-empeños).

**El día del desembolso fija todos los cortes.** Si ese día falta, se usa el último día de ese mes. En el siguiente mes se recupera el día original.

| Desembolso en 2027 | Corte 1 | Corte 2 | Corte 3 | Corte 4 |
|---|---|---|---|---|
| 29 ene | 28 feb | 29 mar | 29 abr | 29 may |
| 30 ene | 28 feb | 30 mar | 30 abr | 30 may |
| 31 ene | 28 feb | 31 mar | 30 abr | 31 may |

En 2028, año bisiesto, los tres primeros cortes de febrero caen el 29. Pagar dos meses juntos o por separado da la misma cobertura.

### Ejemplo de Bs 1.000 al 10 % mensual

El cliente entrega la prenda el 31 de enero de 2027. Cada período incluye el día del corte. El día siguiente comienza otro mes y se cobra entero. Si el empeño sigue activo y no hay pagos, se acumula lo siguiente.

| Fecha | Interés pendiente | Rescate total |
|---|---:|---:|
| 31 ene | Bs 0 | Bs 1.100 por el mínimo de un mes |
| 1 al 28 feb | Bs 100 | Bs 1.100 |
| 1 al 31 mar | Bs 200 | Bs 1.200 |
| 1 al 30 abr | Bs 300 | Bs 1.300 |

Si el 28 de febrero paga Bs 100 de interés y Bs 300 de capital, quedan Bs 700. El 1 de marzo se generan Bs 70 de interés hasta el 31 de marzo. Cada mes se redondea a centavos.

### Cobros y vencimiento

- Se cubren primero los períodos más antiguos. Para abonar capital hay que cubrir todos los intereses pendientes. El rescate exige al menos un mes de interés en total, incluso el día del desembolso.
- El formulario propone cero meses cuando el cliente está al día. Se pueden adelantar meses de forma explícita. Los períodos ya pagados conservan su importe aunque después se reduzca el capital.
- El vencimiento inicial depende del plazo. Al cobrar se conserva la fecha más lejana entre el vencimiento vigente y el corte siguiente a la cobertura pagada.
- La gracia permite esperar para adjudicar y el interés sigue corriendo. Si vence el 28 de febrero y hay 15 días de gracia, se puede adjudicar manualmente desde el 16 de marzo. El rescate o la adjudicación detienen la generación.

### Empeños desde el celular

En **Empeños**, buscá por cliente, CI, número, código o prenda. Abrí **Filtros** para cambiar el estado, la categoría o la cantidad por página. Tocá el nombre del cliente en la lista o elegí **Ver** para abrir la ficha.

En un empeño vigente, revisá el total de rescate y la fecha límite arriba. En **Cobros**, tocá el último mes que querés cobrar, revisá el subtotal y elegí **Cobrar interés**. **Prendas** muestra los artículos y sus avalúos. **Detalles** reúne al cliente, el contrato y las condiciones. Al registrar o editar, podés elegir **Agregar otra prenda** debajo de la última.

Todas las pantallas con filtros que usan [TableToolbar](resources/js/components/admin/common/table-toolbar.tsx) pasan `mobileFilterCount` con la cantidad de filtros activos. En celular, los filtros se agrupan bajo **Filtros** y el buscador muestra "Buscar…". El valor cero también habilita el botón. Las tablas sin filtros omiten esta propiedad y mantienen la barra habitual. En escritorio, `filtersBySearch` viene activo por defecto y acerca los filtros al buscador.

### Cómo cobrar desde la ficha

1. Verificá el cliente y el contrato. Para cobrar necesitás caja abierta y el permiso `empenos.cobrar`.
2. En **Intereses generados**, marcá el último mes que quiere pagar el cliente. Se incluyen los pendientes anteriores. Al desmarcar un mes también se quitan los siguientes. Revisá el subtotal y la fecha cubierta.
3. Elegí **Cobrar interés** para cobrar solo lo seleccionado. **Abonar capital o adelantar** abre un cálculo independiente con todos los meses pendientes hasta el máximo de 24 meses con importe por recibo. Si hay más, cobrá en tandas.
4. Si el cliente retira las prendas, elegí **Rescatar**. El sistema incluye el capital completo y todo el interés que corresponda aunque hayas marcado menos meses. El rescate cierra el contrato y devuelve todas sus prendas juntas.
5. Revisá el importe y la forma de pago antes de confirmar. Si otra persona ya cobró y cambió la cobertura o el saldo, revisá la ficha actualizada y volvé a seleccionar. Los meses pagados se consultan con su recibo en **Intereses pagados**.

Con Bs 1.000 de saldo y tres meses pendientes de Bs 100, marcar el segundo mes permite cobrar Bs 200 y dejar la prenda en custodia. Si el cliente decide retirarla antes de hacer ese pago, el rescate cuesta Bs 1.300. Si ya pagó los Bs 200, en esa misma fecha el rescate cuesta Bs 1.100.

### Ajustar un interés generado

1. En **Intereses generados**, usá el lápiz del mes pendiente. Se requiere el permiso **Empeños → Ajustar interés** (`empenos.ajustar_interes`). Se puede ajustar un empeño vigente sin abrir caja.
2. Ingresá el nuevo importe en Bs, con hasta dos decimales y como máximo el interés original. **Condonar** propone Bs 0. **Restaurar original** propone el valor de la primera generación.
3. Revisá el descuento, escribí un motivo de al menos 15 letras y confirmá. El contador incluye la ñ y las vocales con tilde. Excluye espacios, números y signos. El historial muestra el importe anterior, el nuevo, la fecha y quién lo autorizó. Si otra persona ajustó el mes, cerrá y volvé a abrir el formulario. Si ya se cobró o se cerró el empeño, solo se puede consultar el historial.

Por ejemplo, si dos meses generaron Bs 100 cada uno y el primero baja a Bs 75, quedan Bs 175 de interés. Con Bs 1.000 de capital, el rescate queda en Bs 1.175. El ajuste conserva la tasa, el contrato, los cortes, la cobertura y el vencimiento. Solo el cobro vincula el recibo y mueve caja.

Un mes condonado acompaña al próximo cobro, abono o rescate. No se emiten recibos de Bs 0. Los períodos en cero ya generados quedan fuera del límite de 24 meses con importe. Los adelantos conservan el máximo de 24 y el campo `months_paid` admite hasta 255 períodos por recibo.

Para habilitar la función en otra instalación, ejecutá `php artisan migrate --no-interaction` y `php artisan permissions:sync --no-interaction`. Super Admin ya tiene acceso. Para otros roles existentes, asigná el permiso desde **Roles y permisos**. El historial se guarda en `pawn_interest_adjustments` y el importe vigente en `pawn_interests.interest_amount`.

### Registro y actualización

[PawnInterestSchedule](app/Services/PawnInterestSchedule.php) guarda en `pawn_interests` una fila por contrato y número de período, con fechas, saldo, tasa e importe. [PawnService](app/Services/PawnService.php) vincula los meses cobrados con su recibo mediante `pawn_payment_id`. Generar un período pendiente no mueve caja.

En cada despliegue que incorpore esta tabla, ejecutá una vez estos comandos.

```bash
php artisan migrate --no-interaction
php artisan pawns:interests --history --no-interaction
```

La importación incluye contratos cerrados y conserva los recibos originales. En contratos activos recupera el día original para la cobertura y la renovación. Se puede repetir sin duplicar períodos.

Para actualizar los contratos activos a las 00:01, ejecutá `php artisan schedule:run --no-interaction` cada minuto desde la raíz del proyecto con cron. Se usa la zona horaria de Laravel (`APP_TIMEZONE`). Con UTC el día cambia a las 20:00 en Bolivia. También se completan los períodos al aprobar, abrir la ficha de un contrato, cobrar o adjudicar.

## 12. Contrato único de empeño

Al aprobar el empeño, el sistema genera un PDF A4 para todo el contrato. Un celular y dos anillos se detallan en el mismo documento. La [plantilla](resources/views/pawns/contract.blade.php) es común a todas las categorías. Incluye cantidad, descripción, características, avalúo, monto prestado y tasa por artículo cuando están registrados. Agrega la foto, los gramos, el quilataje o la ley de plata según los datos disponibles.

- El encabezado usa `APP_NAME`. En **Configuración → Empresa** se completan sucursal, teléfono y dirección. Los campos vacíos se omiten. Los cambios se aplican a las emisiones siguientes.
- El QR contiene el código de 16 caracteres del empeño. El documento incluye los datos del cliente, el monto, el interés mensual inicial, el plazo, el primer vencimiento y la gracia. Las condiciones resumen los cobros, los abonos, el rescate y la adjudicación.
- En **Empeños → Acciones**, el ojo azul abre la ficha, la impresora naranja imprime el contrato y el documento rojo descarga el PDF.
- Desde la ficha, con permiso `empenos.ver`, elegí **Ver contrato**, **Descargar PDF** o **Imprimir**. Seleccioná dos copias y firmá ambas con el cliente. Si el navegador no abre el diálogo de impresión, usá **Ver contrato** e imprimí desde el visor PDF.
- El archivo conserva el contenido de la emisión. Las firmas se hacen en papel. Para consultar saldos actuales usá la ficha y los recibos. Antes de usar la plantilla para firmar, revisá su texto con asesoría legal local.

El PDF lleva el título «CONTRATO PRIVADO», un emblema financiero con marca de agua y el número debajo del QR. El cuerpo usa Helvetica regular de 11 puntos, párrafos justificados y encabezados en negrita. Las cuatro cláusulas agrupan garantía, desembolso e interés, devolución y conformidad. Al pie figura la fecha de desembolso en palabras. Completá el lugar de firma a mano. El deudor firma a la izquierda y el acreedor a la derecha. El monto se expresa en cifras y en literal con centésimos. Para el literal se usa la extensión PHP `intl` con la configuración regional `es_BO`. Si falta esa extensión, el documento conserva el monto en cifras. Cada prenda se detalla en un bloque sin bordes, con su foto cuando está disponible. La reimpresión conserva el diseño con el que se emitió el PDF.

### Instalación e historial

En otros entornos, instalá las versiones de Composer registradas y verificá que PHP tenga GD. Aplicá las migraciones antes de registrar nuevos empeños.

```bash
composer install --no-interaction
php artisan migrate --no-interaction
php artisan pawns:contracts --no-interaction
```

El comando completa únicamente los empeños desembolsados sin contrato emitido. Marca el PDF como reconstrucción histórica, calcula el vencimiento original desde el desembolso y usa el capital inicial junto con los datos disponibles al reconstruir. Señala las fotografías históricas inaccesibles. Repetir el comando conserva los archivos emitidos.

[PawnContractService](app/Services/PawnContractService.php) genera el PDF con Dompdf y el QR con BaconQrCode. Al guardar el pendiente se conserva una miniatura de la foto para incluirla en el PDF al aprobar. La tabla auditada `pawn_contracts` almacena una fila por empeño con el PDF en Base64 y su huella SHA-256. El sistema verifica la huella al abrir o descargar. Incluí esta tabla en los respaldos privados de la base. Si falla la emisión al aprobar, se revierte el desembolso y la solicitud sigue pendiente.

## 13. Aprobación de empeños

1. En **Empeños → Nuevo empeño**, elegí el cliente y revisá **Fecha del empeño**. El formulario propone hoy y permite elegir una fecha anterior. Cargá las prendas y presioná **Guardar como pendiente**. Se asigna el código de 16 caracteres. Podés registrar sin caja. La solicitud no reserva saldo, no suma capital prestado y todavía no tiene contrato ni vencimiento.
2. Buscá el código o elegí **Pendiente** en el filtro de estado. El lápiz permite corregir la fecha, el cliente, las prendas, fotos, montos y plazo. La papelera solicita confirmación y aplica borrado lógico a la solicitud, sus prendas y su código. La edición conserva el código y recalcula las condiciones con las categorías del formulario.
3. Abrí la ficha con el ojo. Revisá la fecha, el cliente, los artículos, la tasa, el plazo y el monto propuesto. Elegí **Aprobar e iniciar** y verificá la caja y el importe antes de confirmar **Aprobar y desembolsar**. Se utiliza la caja abierta de quien aprueba. Esperá el mensaje de éxito antes de entregar el efectivo.
4. El empeño pasa a **Vigente**. El sistema registra quién lo creó, quién lo aprobó y cuándo. Asigna el número definitivo, vincula la caja, registra una sola salida, inicia la custodia y emite el PDF. Desde ese momento ya no permite editar ni eliminar. Los empeños desembolsados antes de la migración conservan los datos originales sin atribuirles una aprobación ficticia.

**Ejemplo.** Un empeño de Bs 900 con fecha 31 de enero de 2028 y plazo de dos meses se aprueba el 1 de marzo. Se generan dos meses de interés, del 1 al 29 de febrero y del 1 al 31 de marzo. El contrato indica el 31 de enero como inicio y el 31 de marzo como vencimiento inicial. La caja registra una sola salida de Bs 900 el 1 de marzo. Los intereses quedan pendientes de cobro.

La solicitud guarda la fecha en `pawns.proposed_date`. Al aprobar, [PawnService](app/Services/PawnService.php) vuelve a comprobar que la fecha no sea futura, la pasa a `disbursed_at` e inicia la cobertura en esa fecha. Los pendientes anteriores sin fecha usan el día de aprobación si se aprueban sin editar. Los contratos ya emitidos conservan sus fechas y su PDF.

**Controles.** Si el saldo es insuficiente, la caja se cerró, cambió la solicitud o ya se aprobó, el sistema rechaza el intento. Revisá los datos actualizados antes de volver a confirmar. El servidor compara la versión del pendiente bajo bloqueo y verifica que cliente y categorías sigan activos. El calendario usa la zona horaria de Laravel.

**Permisos.** Cada acción tiene su permiso independiente. Usá `empenos.ver` para consultar, `empenos.crear` para registrar, `empenos.editar` para corregir, `empenos.eliminar` para archivar y `empenos.aprobar` para desembolsar. Al actualizar otro entorno ejecutá `php artisan migrate --no-interaction` y `php artisan permissions:sync --no-interaction`. La sincronización conserva las asignaciones existentes. Revisalas en **Administración → Roles y permisos**.

## 14. Precio de venta al pasar a inventario

En **Empeños → Para inventario**, abrí la ficha y elegí **Pasar a inventario**. Revisá el contrato y las prendas antes de confirmar. El pase cierra el empeño de forma irreversible y no genera un cobro.

- Con `empenos.adjudicar` podés hacer el pase. Con `inventario.editar` podés cambiar el precio antes de confirmar o después en **Inventario**.
- El campo numérico de precio de venta acepta de 1 a 12 cifras, sin signos, separadores ni ceros iniciales. Empieza en Bs 1 y avanza de a Bs 1. El sistema sugiere el avalúo redondeado al boliviano más cercano y conserva el avalúo original. Por ejemplo, para Bs 850,50 sugiere Bs 851. Al editar un precio histórico con centavos, se muestra el valor anterior y se pide un entero nuevo.
- Una fila con varias unidades ingresa como un solo artículo. Indicá el precio del lote completo. Si enviás precios, deben corresponder a todas las filas de ese empeño, identificadas por su ID.
- El costo total sigue siendo el capital pendiente y se reparte según los avalúos originales. La estimación bruta resta ese costo de la suma de precios de venta, antes de descuentos. Por ejemplo, con Bs 800 de capital pendiente y Bs 1.150 de precio de venta, la ganancia bruta estimada es Bs 350.

## 15. Venta de artículos del inventario

### Permisos y actualización

**Operaciones → Inventario** usa `inventario.ver` para consultar y `inventario.editar` para cambiar precios. En **Ventas**, `ventas.crear` permite usar el punto de venta y `ventas.ver` permite consultar el historial e imprimir recibos. Por defecto, el cajero tiene ambos permisos de ventas y el gerente tiene el de consulta.

Al actualizar una instalación, ejecutá `php artisan migrate --no-interaction` antes de sincronizar los permisos por separado. La [migración](database/migrations/2026_12_14_154817_grant_sales_permissions.php) lee las asignaciones anteriores y ejecuta la sincronización. Los roles que usaban el antiguo `inventario.crear` para vender reciben ambos permisos de ventas. En instalaciones nuevas se aplican los [roles iniciales](#roles-iniciales). Los que solo consultaban el inventario reciben `ventas.ver`. El acceso anterior `/admin/inventory/sell` redirige al punto de venta.

### Cómo vender

1. Abrí **Ventas → Punto de venta** con tu caja abierta. También podés marcar artículos disponibles en **Inventario** y elegir **Vender** para empezar con esa selección.
2. Con **F2** buscá por nombre, descripción, número o código público. El número o código exacto aparece primero. Los resultados y el carrito indican el origen **Empeño** o **Manual**. Usá las flechas y **Enter** para agregar o **Esc** para cerrar los resultados. Cada artículo entra una vez. Si la prenda incluye dos anillos, por ejemplo, se cobra el precio del conjunto.
3. En **Cliente → Agregar** elegí una ficha activa o escribí un nombre de hasta 120 caracteres. El buscador de ventas muestra solo los datos básicos y funciona sin `clientes.ver`. La venta conserva el nombre de la ficha al cobrar. Sin comprador, el recibo indica **Venta al público**.
4. Si corresponde, ingresá el descuento en bolivianos con hasta dos decimales. Tiene que ser menor que el subtotal. Con **F4** pasás al cobro. En efectivo, indicá lo recibido o elegí **Exacto**. Por ejemplo, si el subtotal es Bs 200, descontás Bs 10 y recibís Bs 200, devolvés Bs 10 y entran Bs 190 a caja. Con QR se registra el total. En mixto, ingresá la parte por QR y revisá el resto en efectivo. Ambos importes deben ser positivos.
5. Al elegir **Cobrar**, [SaleService](app/Services/SaleService.php) bloquea la caja y los artículos, verifica disponibilidad y precios y registra la venta, las líneas y los movimientos en una transacción. El QR se contabiliza por separado. Si cambió el precio o se vendió una prenda, elegí **Actualizar carrito** y revisá los artículos, el comprador y el cobro antes de continuar.
6. El carrito no reserva prendas. Al recargar en la misma pestaña y caja, se recuperan los artículos si el navegador permite el almacenamiento de sesión. Volvé a indicar cliente, descuento y pago. **Vaciar** pide confirmación. Un cobro exitoso limpia el carrito y devuelve el foco al buscador.

### Historial y recibos

Con `ventas.ver`, elegí **Imprimir recibo** en el aviso de venta o **Recibo** en **Ventas → Historial de ventas**. También podés acceder desde un artículo vendido en Inventario. El historial permite buscar por número de venta, comprador, nombre o número del artículo. Las fechas incluyen ambos días. La [anulación de ventas](docs/pendientes/anulacion-de-ventas.md) queda pendiente.

## 16. Registro manual de inventario

En **Operaciones → Inventario**, el filtro **Todos los orígenes** permite ver **Empeño** o **Manual** junto con el estado, la categoría y la búsqueda. La URL conserva los filtros. Las prendas adjudicadas muestran el número del contrato, con enlace a la ficha para quienes tengan `empenos.ver`. El [pase de empeño](#14-precio-de-venta-al-pasar-a-inventario) mantiene el lote como una sola unidad de venta.

### Registrar una o varias unidades

1. Con `inventario.crear`, elegí **Registrar artículo**. Ingresá el nombre, elegí una categoría activa y agregá una descripción si hace falta.
2. Indicá el costo por unidad desde Bs 0, con hasta dos decimales, y el precio de venta por unidad en bolivianos enteros positivos de hasta 12 cifras. El margen mostrado es el precio menos el costo, antes de descuentos. **Registrar, editar o dar de baja no mueve caja.** El costo sirve para calcular el margen y el valor del inventario.
3. Elegí una cantidad de 1 a 50. Podés subir o tomar una foto dentro del [límite de fotos](#20-límites-de-subida). Al confirmar, todas las unidades se guardan juntas, disponibles y con el mismo archivo de foto. Cada una recibe su número y su código público.
4. Por ejemplo, tres relojes de Bs 82,75 de costo y Bs 120 de precio dejan un margen estimado de Bs 37,25 por reloj. Si se generan los números IN-000010 a IN-000012, podés vender solo IN-000011 y conservar los otros dos disponibles. El [punto de venta](#15-venta-de-artículos-del-inventario) cobra ambos orígenes de la misma manera.

### Editar o dar de baja

- **Editar artículo** usa `inventario.crear`. Permite cambiar nombre, categoría, descripción, costo, precio y foto de una unidad manual disponible. Si la categoría dejó de estar activa, elegí otra. La cantidad se define al registrar. Cambiar o quitar una foto conserva el archivo que puedan compartir otras unidades.
- **Dar de baja** usa `inventario.eliminar`. Al confirmar, el artículo manual disponible y su código quedan dados de baja lógicamente. Se conserva quién lo hizo, su rol y la fecha. El artículo sale del listado y del buscador de ventas.
- **Cambiar precio** usa `inventario.editar` y funciona para ambos orígenes mientras estén disponibles. Una venta impide cambiar el artículo o darlo de baja. [InventoryService](app/Services/InventoryService.php) vuelve a comprobar la disponibilidad y el origen bajo bloqueo antes de cada edición manual o baja.

### Actualización de instalaciones existentes

La [migración de origen](database/migrations/2026_12_14_193210_add_origin_to_inventory_items_table.php) clasifica como `pawn` las filas con `pawn_item_id` y como `manual` las demás, incluidas las bajas. La [migración de permisos](database/migrations/2026_12_14_193210_grant_manual_inventory_permissions.php) conserva el permiso histórico de venta bajo el nombre `inventario.crear_legacy` con baja lógica para evitar que se reactiven sus asignaciones. Sincroniza el catálogo y concede `inventario.crear` e `inventario.eliminar` a los roles con `inventario.editar`. El retroceso de permisos conserva las asignaciones porque pueden haberse modificado desde el panel.

## 17. Archivos adjuntos de préstamos

En **Préstamos → Nueva solicitud**, el bloque **Archivo (opcional)** permite adjuntar **una** foto (JPG, PNG o WEBP) o un PDF, como el CI, una boleta o una garantía. El peso máximo es el de `UPLOAD_MAX_MB` ([§20](#20-límites-de-subida)) y cada préstamo admite hasta 10 adjuntos vigentes (`LoanAttachment::MAX_PER_LOAN`). La solicitud y el archivo se registran juntos. Si el archivo se rechaza, no se crea la solicitud ni queda nada guardado.

En la ficha del préstamo, el panel **Archivos** lista nombre, tamaño, fecha y quién lo subió.

- Con `prestamos.ver` se abre en otra pestaña o se descarga.
- Con `prestamos.crear` se sube **un archivo por vez** con **Subir** y se quita con **Quitar**.
- Quitar es una baja lógica: se conservan el archivo, quién lo quitó y su rol, y vuelve a haber lugar para otro.

### Dónde se guardan

Los adjuntos se guardan en el mismo disco que el resto del sistema, el de `FILESYSTEM_DISK` (S3 en producción), bajo `loans/AAAA-MM/`. [LoanAttachmentService](app/Services/LoanAttachmentService.php) los sube como **privados**, aunque el disco `s3` suba las fotos como públicas, y con un nombre aleatorio. El sistema nunca comparte su dirección. [LoanAttachmentController](app/Http/Controllers/Admin/LoanAttachmentController.php) los lee del disco y los entrega después de revisar el permiso y que el archivo pertenezca a ese préstamo. Cada adjunto recuerda su disco, así que si se cambia `FILESYSTEM_DISK`, los anteriores se siguen abriendo desde el disco original.

**Revisá el bucket.** La subida privada depende de que el bucket respete las ACL de cada objeto. Si el bucket entero es público, por política o por un dominio público como en R2, los adjuntos también quedan accesibles para quien tenga la dirección exacta. En ese caso, bloqueá el acceso público a la carpeta `loans/` en la configuración del bucket.

Al actualizar una instalación, ejecutá `php artisan migrate --no-interaction` para crear la tabla `loan_attachments`.

## 18. Tipos de préstamo sin mora

En **Catálogos → Tipos de préstamo**, el **Tipo de mora** puede ser **Monto fijo por día**, **% de la cuota por día** o **Sin mora**. Con **Sin mora**, el formulario oculta el valor y los días de gracia, y [LoanProductRequest](app/Http/Requests/Admin/LoanProductRequest.php) los guarda en cero.

Cada préstamo copia la regla de mora de su tipo al registrarse. Cambiar un tipo a **Sin mora** solo afecta a las solicitudes nuevas. Los préstamos existentes conservan su regla. En un préstamo sin mora, [LoanService::refreshLateFees](app/Services/LoanService.php) no genera recargo. Las cuotas atrasadas siguen figurando como vencidas y el préstamo aparece en el filtro **En mora**.

Por ejemplo, una cuota de Bs 50 que vence el martes y se cobra diez días después sigue siendo de Bs 50.

## 19. Plazo de los préstamos

En la solicitud, el **Plazo (días)** arranca con los **Días del préstamo** del tipo y se puede ajustar para cada cliente. El enlace **usar** vuelve al valor sugerido. La frecuencia y los días de cobro no cambian el plazo: solo lo reparten en cuotas. Debajo del campo se ven las cuotas y los días de cobro que resultan. [PaymentFrequency::installmentsFor](app/Enums/PaymentFrequency.php) hace la cuenta. El servidor la repite al simular y al registrar, y no acepta un número de cuotas enviado directamente.

| 24 días, Lun a Sáb | Cuotas | Días de cobro |
|---|---|---|
| Diario | 24 diarias | 24 |
| Semanal | 4 semanales | 24 |
| Quincenal | 2 quincenales | 26 |
| Mensual | 1 mensual | 26 |

Cuando la división no es exacta, se redondea a la cuota más cercana. Por ejemplo, 36 días cobrados semanalmente son 6 cuotas.

### Fecha del préstamo y resumen

Junto al tipo de préstamo se elige la **Fecha del préstamo**. Arranca en hoy y puede ser anterior, para cargar préstamos ya entregados, o posterior, hasta un año. La simulación y el desembolso cuentan las cuotas desde esa fecha. La caja registra la salida el día real del desembolso. Con una fecha pasada, el formulario y el resumen avisan que habrá cuotas vencidas: al desembolsar, esas cuotas pueden sumar mora. Los préstamos anteriores a este cambio no tienen fecha y cuentan desde el desembolso.

**Registrar solicitud** abre un resumen con el cliente, el garante, las condiciones, los importes, la primera y la última cuota, la renovación, los archivos y las observaciones. **Confirmar y registrar** envía la solicitud. Si el servidor rechaza algún dato, el resumen se cierra para mostrar el error en el formulario.

## 20. Límites de subida

Un solo valor del `.env` limita el peso de **toda** foto o archivo: clientes, fachadas, prendas, inventario, visitas del cobrador y adjuntos de préstamos.

```
UPLOAD_MAX_MB=5
```

[config/uploads.php](config/uploads.php) lo lee y [UploadLimits](app/Support/UploadLimits.php) arma la regla y el mensaje. Por ejemplo: "La foto no puede pesar más de 5 MB." Las pantallas reciben el mismo tope como `uploads` y avisan antes de enviar mediante [useUploadLimits](resources/js/hooks/use-upload-limits.ts). El servidor valida siempre.

- Después de cambiar el `.env` en producción, ejecutá `php artisan config:clear` o volvé a generar la caché con `php artisan config:cache`.
- **PHP también limita.** `upload_max_filesize` es el tope por archivo y `post_max_size` el de todo el envío, en `php.ini`. Deben ser iguales o mayores que `UPLOAD_MAX_MB`. Un empeño con varias prendas envía todas sus fotos juntas, así que `post_max_size` tiene que alcanzar para el total.
- Para un campo de subida nuevo, usá `UploadLimits::rule()` y `UploadLimits::messages()` en la validación, y `useUploadLimits().sizeError(file)` en la pantalla.
