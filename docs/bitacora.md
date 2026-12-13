# Bitácora de Préstamos

[Guía del proyecto](../GUIA.md) · [Pendientes](pendientes/)

Cada entrada registra el comportamiento que cambió, cómo se comprobó y qué queda por revisar. Las entradas más recientes van primero.

## 12/12/2026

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
