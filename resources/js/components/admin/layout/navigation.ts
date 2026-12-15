/**
 * OPCIONES DEL MENÚ en un solo lugar: las usan el menú lateral (admin-sidebar.tsx) y el buscador rápido Ctrl+K (command-menu.tsx).
 * Para sumar una pantalla, agrégala al grupo que corresponda. Íconos: https://lucide.dev/icons
 * permission: la opción solo aparece para quien tiene ese permiso (config/roles.php). Con una lista, basta uno.
 */
import { type NavItem } from '@/types';
import {
    BarChart3,
    Bike,
    Boxes,
    Contact,
    Gem,
    HandCoins,
    LayoutGrid,
    Map as MapIcon,
    Package,
    Radar,
    Receipt,
    Settings2,
    ShieldCheck,
    ShoppingCart,
    Tags,
    Users,
    Vault,
    Wallet,
} from 'lucide-react';

export interface NavGroup {
    label: string;
    items: NavItem[];
}

export const navGroups: NavGroup[] = [
    {
        label: 'Plataforma',
        items: [
            { title: 'Dashboard', url: '/dashboard', icon: LayoutGrid },
            { title: 'App del cobrador', url: '/cobrador', icon: Bike, permission: 'cobranza.ver' },
        ],
    },
    {
        label: 'Operaciones',
        items: [
            { title: 'Préstamos', url: '/admin/loans', icon: HandCoins, permission: 'prestamos.ver' },
            { title: 'Empeños', url: '/admin/pawns', icon: Gem, permission: 'empenos.ver' },
            { title: 'Inventario', url: '/admin/inventory', icon: Boxes, permission: 'inventario.ver' },
            { title: 'Clientes', url: '/admin/customers', icon: Contact, permission: 'clientes.ver' },
        ],
    },
    {
        label: 'Ventas',
        items: [
            { title: 'Punto de venta', url: '/admin/pos', icon: ShoppingCart, permission: 'ventas.crear' },
            { title: 'Historial de ventas', url: '/admin/sales', icon: Receipt, permission: 'ventas.ver' },
        ],
    },
    {
        label: 'Caja',
        items: [
            { title: 'Cajas', url: '/admin/cash', icon: Vault, permission: ['cajas.ver', 'cajas.crear', 'cajas.editar', 'cajas.cerrar'] },
            { title: 'Rendiciones', url: '/admin/settlements', icon: Wallet, permission: 'rendiciones.ver' },
        ],
    },
    {
        label: 'Cobranza',
        items: [
            { title: 'Monitoreo GPS', url: '/admin/monitor', icon: Radar, permission: 'monitoreo.ver' },
            { title: 'Rutas', url: '/admin/routes', icon: MapIcon, permission: 'rutas.ver' },
            { title: 'Reportes', url: '/admin/reports', icon: BarChart3, permission: 'reportes.ver' },
        ],
    },
    {
        label: 'Administración',
        items: [
            { title: 'Tipos de préstamo', url: '/admin/loan-products', icon: Package, permission: 'catalogos.ver' },
            { title: 'Categorías de prenda', url: '/admin/pawn-categories', icon: Tags, permission: 'catalogos.ver' },
            { title: 'Configuración', url: '/admin/configuration', icon: Settings2, permission: 'configuracion.ver' },
            { title: 'Usuarios', url: '/admin/users', icon: Users, permission: 'usuarios.ver' },
            { title: 'Roles y permisos', url: '/admin/roles', icon: ShieldCheck, permission: 'roles.ver' },
        ],
    },
];
