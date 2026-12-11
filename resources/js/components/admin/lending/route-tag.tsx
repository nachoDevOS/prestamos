/** Nombre de la ruta de cobranza con su color. Uso: <RouteTag name="Centro" color="#2563eb" /> */
export function RouteTag({ name, color }: { name: string; color: string }) {
    return (
        <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            {name}
        </span>
    );
}
