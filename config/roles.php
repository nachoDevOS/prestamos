<?php

/*
| CATÁLOGO DE ROLES Y PERMISOS
|
| Aquí se declaran los MÓDULOS del sistema y qué ACCIONES tiene cada uno.
| Cada combinación es un permiso: "usuarios.ver", "prestamos.aprobar", "cobranza.cobrar"...
|
| Al agregar un módulo nuevo (ej: ventas):
|   1. Súmalo en 'modules' con sus acciones.
|   2. Corre:  php artisan permissions:sync
|   3. En Administración → Roles marca qué roles lo pueden usar.
|   4. Protege sus rutas con ->middleware('can:ventas.ver') (ver routes/admin.php).
*/

return [

    // Rol con TODOS los permisos siempre (no se puede editar ni eliminar). Ver AppServiceProvider (Gate::before).
    'super_admin' => 'Super Admin',

    // Rol que recibe quien se registra solo desde /register
    'default_role' => 'Operador',

    // Nombre en pantalla de cada acción (columnas de la tabla de permisos)
    'actions' => [
        'ver' => 'Ver',
        'crear' => 'Crear',
        'editar' => 'Editar',
        'eliminar' => 'Eliminar',
        'aprobar' => 'Aprobar',
        'desembolsar' => 'Desembolsar',
        'cobrar' => 'Cobrar',
        'anular' => 'Anular',
        'ajustar_interes' => 'Ajustar interés',
        'adjudicar' => 'Pasar a inventario',
        'cerrar' => 'Cerrar',
        'exportar' => 'Exportar',
    ],

    // Módulos del sistema (filas de la tabla de permisos)
    'modules' => [
        'prestamos' => [
            'label' => 'Préstamos',
            'description' => 'Solicitudes, aprobación, desembolso y cobro en oficina. Anular = anular cobros.',
            'actions' => ['ver', 'crear', 'aprobar', 'desembolsar', 'cobrar', 'anular'],
        ],
        'empenos' => [
            'label' => 'Empeños',
            'description' => 'Registrar empeños, cobrar intereses, rescatar prendas y pasarlas a inventario.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar', 'aprobar', 'cobrar', 'ajustar_interes', 'adjudicar'],
        ],
        'cobranza' => [
            'label' => 'App de cobranza',
            'description' => 'Pantalla del cobrador en el celular: su ruta del día, mapa, cobros y visitas con GPS.',
            'actions' => ['ver', 'cobrar'],
        ],
        'monitoreo' => [
            'label' => 'Monitoreo de cobradores',
            'description' => 'Mapa en vivo de los cobradores y sus cobros y visitas del día.',
            'actions' => ['ver'],
        ],
        'rendiciones' => [
            'label' => 'Rendiciones',
            'description' => 'Recibir en caja el efectivo que cobraron los cobradores en la calle.',
            'actions' => ['ver', 'crear'],
        ],
        'cajas' => [
            'label' => 'Cajas',
            'description' => 'Ver = todas las cajas. Crear = abrir cajas. Editar = ingresos, retiros y gastos. Cerrar = arqueo.',
            'actions' => ['ver', 'crear', 'editar', 'cerrar'],
        ],
        'inventario' => [
            'label' => 'Inventario',
            'description' => 'Prendas a la venta. Crear = registrar artículos a mano. Editar = cambiar precio. Eliminar = dar de baja artículos manuales.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'ventas' => [
            'label' => 'Ventas',
            'description' => 'Punto de venta e historial de ventas de artículos del inventario. Crear = vender.',
            'actions' => ['ver', 'crear'],
        ],
        'reportes' => [
            'label' => 'Reportes',
            'description' => 'Cartera, mora, cobranza por cobrador, empeños y caja.',
            'actions' => ['ver', 'exportar'],
        ],
        'clientes' => [
            'label' => 'Clientes',
            'description' => 'Registro de clientes con sus datos personales, CI, foto y lugares en el mapa.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'rutas' => [
            'label' => 'Rutas de cobranza',
            'description' => 'Zonas de cobranza y el cobrador asignado a cada una.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'catalogos' => [
            'label' => 'Catálogos',
            'description' => 'Tipos de préstamo, categorías de prenda y feriados.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'configuracion' => [
            'label' => 'Configuración',
            'description' => 'Datos de la empresa, precio del oro y parámetros generales.',
            'actions' => ['ver', 'editar'],
        ],
        'usuarios' => [
            'label' => 'Usuarios',
            'description' => 'Cuentas del sistema. Editar incluye activar y desactivar.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'roles' => [
            'label' => 'Roles y permisos',
            'description' => 'Qué puede hacer cada rol.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
    ],

    // Roles que se crean la primera vez (php artisan permissions:sync). Después se editan desde el panel.
    // '*' = todos los permisos.
    'defaults' => [
        'Administrador' => ['*'],
        'Gerente' => [
            'prestamos.ver', 'prestamos.crear', 'prestamos.aprobar', 'prestamos.anular',
            'empenos.ver', 'empenos.adjudicar', 'monitoreo.ver', 'rendiciones.ver', 'cajas.ver', 'cajas.crear',
            'inventario.ver', 'inventario.crear', 'inventario.editar', 'inventario.eliminar', 'ventas.ver', 'reportes.ver', 'reportes.exportar',
            'clientes.ver', 'clientes.crear', 'clientes.editar', 'rutas.ver', 'rutas.crear', 'rutas.editar',
            'catalogos.ver', 'configuracion.ver', 'usuarios.ver',
        ],
        'Cajero' => [
            'prestamos.ver', 'prestamos.crear', 'prestamos.desembolsar', 'prestamos.cobrar',
            'empenos.ver', 'empenos.crear', 'empenos.editar', 'empenos.aprobar', 'empenos.cobrar', 'rendiciones.ver', 'rendiciones.crear',
            'cajas.editar', 'cajas.cerrar', 'inventario.ver', 'ventas.ver', 'ventas.crear', 'clientes.ver', 'clientes.crear', 'clientes.editar',
        ],
        'Cobrador' => ['cobranza.ver', 'cobranza.cobrar', 'clientes.ver', 'prestamos.ver'],
        'Supervisor' => ['usuarios.ver'],
        'Operador' => [],
    ],

];
