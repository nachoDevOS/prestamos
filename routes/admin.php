<?php

use App\Http\Controllers\Admin\CashRegisterController;
use App\Http\Controllers\Admin\CollectionRouteController;
use App\Http\Controllers\Admin\CustomerAddressController;
use App\Http\Controllers\Admin\CustomerController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\ExampleController;
use App\Http\Controllers\Admin\InventoryController;
use App\Http\Controllers\Admin\LoanAttachmentController;
use App\Http\Controllers\Admin\LoanController;
use App\Http\Controllers\Admin\LoanProductController;
use App\Http\Controllers\Admin\MonitorController;
use App\Http\Controllers\Admin\PawnCategoryController;
use App\Http\Controllers\Admin\PawnController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\RoleController;
use App\Http\Controllers\Admin\SaleController;
use App\Http\Controllers\Admin\SettingController;
use App\Http\Controllers\Admin\Settings\PasswordController;
use App\Http\Controllers\Admin\Settings\ProfileController;
use App\Http\Controllers\Admin\SettlementController;
use App\Http\Controllers\Admin\UserController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
| RUTAS DEL PANEL ADMIN
| Todo lo que está aquí requiere haber iniciado sesión ('auth').
| Controladores: app/Http/Controllers/Admin   ·   Páginas: resources/js/pages/admin
*/

Route::middleware('auth')->group(function () {
    // /dashboard → DashboardController (calcula las métricas) → pages/admin/dashboard.tsx
    Route::get('dashboard', DashboardController::class)->name('dashboard');

    // Mis ajustes (cada usuario): perfil, contraseña y apariencia
    Route::redirect('settings', 'settings/profile');
    Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::get('settings/password', [PasswordController::class, 'edit'])->name('password.edit');
    Route::put('settings/password', [PasswordController::class, 'update'])->name('password.update');
    Route::get('settings/appearance', fn () => Inertia::render('admin/settings/appearance'))->name('appearance');

    // Gestión del sistema. Cada ruta pide un PERMISO del catálogo (config/roles.php):
    //   ->middleware('can:usuarios.ver') → si el rol no lo tiene, se muestra la página 403.
    //   El Super Admin pasa siempre (AppServiceProvider → Gate::before).
    //   prefix('admin') → las URLs empiezan con /admin   ·   name('admin.') → route('admin.users.index')
    Route::prefix('admin')->name('admin.')->group(function () {
        // Usuarios: listado con búsqueda, filtros, orden y paginación
        Route::get('users', [UserController::class, 'index'])->name('users.index')->middleware('can:usuarios.ver');
        Route::post('users', [UserController::class, 'store'])->name('users.store')->middleware('can:usuarios.crear');
        // {user} = id; Laravel busca el usuario solo (route model binding)
        Route::put('users/{user}', [UserController::class, 'update'])->name('users.update')->middleware('can:usuarios.editar');
        // Activar / desactivar cuenta (usa el permiso de editar)
        Route::patch('users/{user}/toggle', [UserController::class, 'toggle'])->name('users.toggle')->middleware('can:usuarios.editar');
        Route::delete('users/{user}', [UserController::class, 'destroy'])->name('users.destroy')->middleware('can:usuarios.eliminar');

        // Roles y permisos
        Route::get('roles', [RoleController::class, 'index'])->name('roles.index')->middleware('can:roles.ver');
        Route::get('roles/create', [RoleController::class, 'create'])->name('roles.create')->middleware('can:roles.crear');
        Route::post('roles', [RoleController::class, 'store'])->name('roles.store')->middleware('can:roles.crear');
        Route::get('roles/{role}/edit', [RoleController::class, 'edit'])->name('roles.edit')->middleware('can:roles.editar');
        Route::put('roles/{role}', [RoleController::class, 'update'])->name('roles.update')->middleware('can:roles.editar');
        Route::delete('roles/{role}', [RoleController::class, 'destroy'])->name('roles.destroy')->middleware('can:roles.eliminar');

        // Clientes: registro con datos personales, CI y foto; ficha con sus lugares en el mapa, préstamos y empeños
        Route::get('customers', [CustomerController::class, 'index'])->name('customers.index')->middleware('can:clientes.ver');
        Route::get('customers-search', [CustomerController::class, 'search'])->name('customers.search')->middleware('can:clientes.ver');
        Route::post('customers', [CustomerController::class, 'store'])->name('customers.store')->middleware('can:clientes.crear');
        Route::get('customers/{customer}', [CustomerController::class, 'show'])->name('customers.show')->middleware('can:clientes.ver');
        Route::put('customers/{customer}', [CustomerController::class, 'update'])->name('customers.update')->middleware('can:clientes.editar');
        Route::delete('customers/{customer}', [CustomerController::class, 'destroy'])->name('customers.destroy')->middleware('can:clientes.eliminar');
        Route::post('customers/{customer}/addresses', [CustomerAddressController::class, 'store'])->name('customers.addresses.store')->middleware('can:clientes.editar');
        Route::post('customers/{customer}/addresses/{address}', [CustomerAddressController::class, 'update'])->name('customers.addresses.update')->middleware('can:clientes.editar');
        Route::delete('customers/{customer}/addresses/{address}', [CustomerAddressController::class, 'destroy'])->name('customers.addresses.destroy')->middleware('can:clientes.editar');

        // Préstamos: solicitud → aprobación → desembolso → cobros. La lógica de dinero está en App\Services\LoanService
        Route::get('loans', [LoanController::class, 'index'])->name('loans.index')->middleware('can:prestamos.ver');
        Route::get('loans/create', [LoanController::class, 'create'])->name('loans.create')->middleware('can:prestamos.crear');
        Route::get('loans-quote', [LoanController::class, 'quote'])->name('loans.quote')->middleware('can:prestamos.crear');
        Route::post('loans', [LoanController::class, 'store'])->name('loans.store')->middleware('can:prestamos.crear');
        Route::get('loans/{loan}', [LoanController::class, 'show'])->name('loans.show')->middleware('can:prestamos.ver');
        Route::post('loans/{loan}/approve', [LoanController::class, 'approve'])->name('loans.approve')->middleware('can:prestamos.aprobar');
        Route::post('loans/{loan}/reject', [LoanController::class, 'reject'])->name('loans.reject')->middleware('can:prestamos.aprobar');
        Route::post('loans/{loan}/cancel', [LoanController::class, 'cancel'])->name('loans.cancel')->middleware('can:prestamos.anular');
        Route::post('loans/{loan}/disburse', [LoanController::class, 'disburse'])->name('loans.disburse')->middleware('can:prestamos.desembolsar');
        Route::post('loans/{loan}/payments', [LoanController::class, 'pay'])->name('loans.pay')->middleware('can:prestamos.cobrar');
        Route::post('loans/{loan}/payments/{payment}/void', [LoanController::class, 'voidPayment'])->name('loans.payments.void')->middleware('can:prestamos.anular');
        Route::get('loans/{loan}/payments/{payment}/receipt', [LoanController::class, 'receipt'])->name('loans.receipt')->middleware('can:prestamos.ver');
        Route::post('loans/{loan}/attachments', [LoanAttachmentController::class, 'store'])->name('loans.attachments.store')->middleware('can:prestamos.crear');
        Route::get('loans/{loan}/attachments/{attachment}', [LoanAttachmentController::class, 'show'])->name('loans.attachments.show')->middleware('can:prestamos.ver');
        Route::delete('loans/{loan}/attachments/{attachment}', [LoanAttachmentController::class, 'destroy'])->name('loans.attachments.destroy')->middleware('can:prestamos.crear');

        // Empeños: prendas en garantía, interés mensual, rescate y adjudicación. Lógica en App\Services\PawnService
        Route::get('pawns', [PawnController::class, 'index'])->name('pawns.index')->middleware('can:empenos.ver');
        Route::get('pawns/create', [PawnController::class, 'create'])->name('pawns.create')->middleware('can:empenos.crear');
        Route::post('pawns', [PawnController::class, 'store'])->name('pawns.store')->middleware('can:empenos.crear');
        Route::get('pawns/{pawn}', [PawnController::class, 'show'])->name('pawns.show')->middleware('can:empenos.ver');
        Route::get('pawns/{pawn}/contract', [PawnController::class, 'contract'])->name('pawns.contract')->middleware('can:empenos.ver');
        Route::get('pawns/{pawn}/edit', [PawnController::class, 'edit'])->name('pawns.edit')->middleware('can:empenos.editar');
        Route::put('pawns/{pawn}', [PawnController::class, 'update'])->name('pawns.update')->middleware('can:empenos.editar');
        Route::delete('pawns/{pawn}', [PawnController::class, 'destroy'])->name('pawns.destroy')->middleware('can:empenos.eliminar');
        Route::post('pawns/{pawn}/approve', [PawnController::class, 'approve'])->name('pawns.approve')->middleware('can:empenos.aprobar');
        Route::post('pawns/{pawn}/interests/{period}/adjustments', [PawnController::class, 'adjustInterest'])
            ->whereNumber('period')->name('pawns.interests.adjust')->middleware('can:empenos.ajustar_interes');
        Route::post('pawns/{pawn}/payments', [PawnController::class, 'pay'])->name('pawns.pay')->middleware('can:empenos.cobrar');
        Route::post('pawns/{pawn}/forfeit', [PawnController::class, 'forfeit'])->name('pawns.forfeit')->middleware('can:empenos.adjudicar');
        Route::get('pawns/{pawn}/payments/{payment}/receipt', [PawnController::class, 'receipt'])->name('pawns.receipt')->middleware('can:empenos.ver');

        // Inventario de prendas adjudicadas
        Route::get('inventory', [InventoryController::class, 'index'])->name('inventory.index')->middleware('can:inventario.ver');
        Route::post('inventory', [InventoryController::class, 'store'])->name('inventory.store')->middleware('can:inventario.crear');
        Route::put('inventory/{inventoryItem}/manual', [InventoryController::class, 'updateManual'])->name('inventory.manual.update')->middleware('can:inventario.crear');
        Route::delete('inventory/{inventoryItem}', [InventoryController::class, 'destroy'])->name('inventory.destroy')->middleware('can:inventario.eliminar');
        Route::put('inventory/{inventoryItem}', [InventoryController::class, 'update'])->name('inventory.update')->middleware('can:inventario.editar');
        Route::get('inventory/sell', fn () => to_route('admin.pos', status: 301));

        Route::middleware('can:ventas.crear')->group(function () {
            Route::get('pos', [SaleController::class, 'pos'])->name('pos');
            Route::get('pos/search', [SaleController::class, 'search'])->name('pos.search');
            Route::get('pos/customers', [SaleController::class, 'customers'])->name('pos.customers');
            Route::post('sales', [SaleController::class, 'store'])->name('sales.store');
        });
        Route::get('sales', [SaleController::class, 'index'])->name('sales.index')->middleware('can:ventas.ver');
        Route::get('sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('sales.receipt')->middleware('can:ventas.ver');

        // Cajas: cada uno entra a la suya; con cajas.ver se ven todas (el controlador lo revisa)
        Route::get('cash', [CashRegisterController::class, 'index'])->name('cash.index');
        Route::get('cash/mine', [CashRegisterController::class, 'mine'])->name('cash.mine');
        Route::post('cash', [CashRegisterController::class, 'store'])->name('cash.store')->middleware('can:cajas.crear');
        Route::get('cash/{cashRegister}', [CashRegisterController::class, 'show'])->name('cash.show');
        Route::post('cash/{cashRegister}/movements', [CashRegisterController::class, 'movement'])->name('cash.movements.store');
        Route::post('cash/{cashRegister}/close', [CashRegisterController::class, 'close'])->name('cash.close');

        // Rendiciones de los cobradores
        Route::get('settlements', [SettlementController::class, 'index'])->name('settlements.index')->middleware('can:rendiciones.ver');
        Route::post('settlements', [SettlementController::class, 'store'])->name('settlements.store')->middleware('can:rendiciones.crear');

        // Monitoreo de cobradores en el mapa
        Route::get('monitor', [MonitorController::class, 'index'])->name('monitor.index')->middleware('can:monitoreo.ver');

        // Reportes (pantalla única) y exportación a CSV
        Route::get('reports', [ReportController::class, 'index'])->name('reports.index')->middleware('can:reportes.ver');
        Route::get('reports/export', [ReportController::class, 'export'])->name('reports.export')->middleware('can:reportes.exportar');

        // Rutas de cobranza
        Route::get('routes', [CollectionRouteController::class, 'index'])->name('routes.index')->middleware('can:rutas.ver');
        Route::post('routes', [CollectionRouteController::class, 'store'])->name('routes.store')->middleware('can:rutas.crear');
        Route::put('routes/{collectionRoute}', [CollectionRouteController::class, 'update'])->name('routes.update')->middleware('can:rutas.editar');
        Route::delete('routes/{collectionRoute}', [CollectionRouteController::class, 'destroy'])->name('routes.destroy')->middleware('can:rutas.eliminar');

        // Catálogos: productos de crédito, categorías de prenda y feriados
        Route::get('loan-products', [LoanProductController::class, 'index'])->name('loan-products.index')->middleware('can:catalogos.ver');
        Route::post('loan-products', [LoanProductController::class, 'store'])->name('loan-products.store')->middleware('can:catalogos.crear');
        Route::put('loan-products/{loanProduct}', [LoanProductController::class, 'update'])->name('loan-products.update')->middleware('can:catalogos.editar');
        Route::delete('loan-products/{loanProduct}', [LoanProductController::class, 'destroy'])->name('loan-products.destroy')->middleware('can:catalogos.eliminar');
        Route::get('pawn-categories', [PawnCategoryController::class, 'index'])->name('pawn-categories.index')->middleware('can:catalogos.ver');
        Route::post('pawn-categories', [PawnCategoryController::class, 'store'])->name('pawn-categories.store')->middleware('can:catalogos.crear');
        Route::put('pawn-categories/{pawnCategory}', [PawnCategoryController::class, 'update'])->name('pawn-categories.update')->middleware('can:catalogos.editar');
        Route::delete('pawn-categories/{pawnCategory}', [PawnCategoryController::class, 'destroy'])->name('pawn-categories.destroy')->middleware('can:catalogos.eliminar');
        Route::post('holidays', [SettingController::class, 'storeHoliday'])->name('holidays.store')->middleware('can:catalogos.crear');
        Route::delete('holidays/{holiday}', [SettingController::class, 'destroyHoliday'])->name('holidays.destroy')->middleware('can:catalogos.eliminar');

        // Configuración del negocio
        Route::get('configuration', [SettingController::class, 'edit'])->name('configuration.edit')->middleware('can:configuracion.ver');
        Route::put('configuration', [SettingController::class, 'update'])->name('configuration.update')->middleware('can:configuracion.editar');

        // Páginas de EJEMPLO con datos escritos a mano (app/Support/ExampleData.php).
        // Productos y ventas se filtran y paginan EN EL SERVIDOR igual que un módulo real.
        // Bórralas cuando ya no las necesites.
        Route::prefix('examples')->name('examples.')->group(function () {
            Route::get('products', [ExampleController::class, 'products'])->name('products');
            Route::post('products', [ExampleController::class, 'storeProduct'])->name('products.store');
            Route::post('products/reset', [ExampleController::class, 'resetProducts'])->name('products.reset');
            Route::put('products/{id}', [ExampleController::class, 'updateProduct'])->whereNumber('id')->name('products.update');
            Route::delete('products/{id}', [ExampleController::class, 'destroyProduct'])->whereNumber('id')->name('products.destroy');
            Route::get('sales', [ExampleController::class, 'sales'])->name('sales');
            Route::redirect('customers', '/admin/customers');
            Route::get('tasks', fn () => Inertia::render('admin/examples/tasks'))->name('tasks');
            Route::get('form', fn () => Inertia::render('admin/examples/form'))->name('form');
            Route::get('components', fn () => Inertia::render('admin/examples/components'))->name('components');
        });
    });
});
