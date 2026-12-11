/**
 * MENÚ LATERAL del panel. Las opciones están en navigation.ts (también las usa el buscador Ctrl+K).
 * Íconos disponibles: https://lucide.dev/icons
 *
 * permission: la opción solo aparece para quien tiene ese permiso (config/roles.php).
 * Si un grupo se queda sin opciones visibles, el grupo entero no se muestra.
 */
import { NavMain } from '@/components/admin/layout/nav-main';
import { NavUser } from '@/components/admin/layout/nav-user';
import { navGroups } from '@/components/admin/layout/navigation';
import AppLogo from '@/components/shared/app-logo';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { type NavItem } from '@/types';
import { Link } from '@inertiajs/react';
import { Palette, Settings } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

// Enlaces de abajo del menú
const footerNavItems: NavItem[] = [
    {
        title: 'Mi perfil',
        url: '/settings/profile',
        icon: Settings,
    },
    {
        title: 'Apariencia',
        url: '/settings/appearance',
        icon: Palette,
    },
];

// Posición del scroll del menú. Vive fuera del componente porque el menú se vuelve a montar en cada cambio de página
let menuScroll = 0;

export function AdminSidebar() {
    const contentRef = useRef<HTMLDivElement>(null);

    // Al montar, vuelve a la posición donde estaba el menú (si no, arranca siempre desde arriba)
    useLayoutEffect(() => {
        if (contentRef.current) contentRef.current.scrollTop = menuScroll;
    }, []);

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            className="group-data-[collapsible=icon]:overflow-visible group-data-[collapsible=icon]:p-0! hover:bg-transparent"
                        >
                            <Link href="/dashboard" prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent ref={contentRef} onScroll={(e) => (menuScroll = e.currentTarget.scrollTop)}>
                {navGroups.map((group) => (
                    <NavMain key={group.label} label={group.label} items={group.items} />
                ))}
            </SidebarContent>

            <SidebarFooter>
                <NavMain items={footerNavItems} className="mt-auto" />
                {/* Botón del usuario (abre Ajustes / Cerrar sesión) */}
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
