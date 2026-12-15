<?php

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            // En instalaciones nuevas el catálogo ya separa la carga manual de la venta.
            if (Permission::where('name', 'inventario.eliminar')->exists()) {
                return;
            }

            $roles = Role::whereHas('permissions', fn (Builder $query) => $query->whereIn('name', ['inventario.crear', 'inventario.ver']))
                ->with('permissions')->get();

            Permission::where('name', 'inventario.crear')->first()?->update(['name' => 'inventario.crear_legacy']);

            if (Artisan::call('permissions:sync') !== 0) {
                throw new RuntimeException('No se pudieron sincronizar los permisos de ventas.');
            }

            foreach ($roles as $role) {
                $role->givePermissionTo($role->permissions->contains('name', 'inventario.crear')
                    ? ['ventas.ver', 'ventas.crear']
                    : ['ventas.ver']);
            }
        });
    }

    /** No se pueden distinguir las asignaciones migradas de las concedidas después desde el panel. */
    public function down(): void {}
};
