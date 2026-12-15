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
            // La baja lógica del permiso de venta conservó sus asignaciones a roles y usuarios.
            Permission::onlyTrashed()->where('name', 'inventario.crear')->first()?->update(['name' => 'inventario.crear_legacy']);

            if (Artisan::call('permissions:sync') !== 0) {
                throw new RuntimeException('No se pudieron sincronizar los permisos de inventario.');
            }

            $roles = Role::whereHas('permissions', fn (Builder $query) => $query->where('name', 'inventario.editar'))->get();
            foreach ($roles as $role) {
                $role->givePermissionTo(['inventario.crear', 'inventario.eliminar']);
            }
        });
    }

    /** No se pueden distinguir las asignaciones migradas de las concedidas después desde el panel. */
    public function down(): void {}
};
