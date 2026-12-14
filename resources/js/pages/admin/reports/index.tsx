import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { RowActions, ViewLink } from '@/components/admin/common/row-actions';
import { StatGrid } from '@/components/admin/common/stat-card';
import { Panel } from '@/components/admin/dashboard/panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay } from '@/lib/format';
import { money } from '@/lib/money';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { BarChart3, Download } from 'lucide-react';
import { useState } from 'react';

/*
 * PÁGINA: Reportes  (ruta /admin/reports, permiso reportes.ver)
 * Props: ReportController@index. Todos los reportes tienen la misma forma (resumen + columnas + filas),
 * así esta pantalla y el CSV (reportes.exportar) sirven para cualquiera.
 */

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Reportes', href: '/admin/reports' }];

type Format = 'money' | 'number' | 'percent' | 'date' | 'link';

interface ReportData {
    summary: { label: string; value: string; tone?: string }[];
    columns: { key: string; label: string; format?: Format }[];
    rows: Record<string, unknown>[];
}

interface Props {
    reports: { id: string; name: string; description: string; ranged: boolean }[];
    current: string;
    filters: { report: string; from: string; to: string };
    data: ReportData;
}

const toneClass: Record<string, string> = {
    green: 'text-emerald-700 dark:text-emerald-400',
    amber: 'text-amber-700 dark:text-amber-400',
    red: 'text-rose-700 dark:text-rose-400',
};

function renderCell(value: unknown, format?: Format, allowLink = true): React.ReactNode {
    if (value === null || value === undefined || value === '') return '—';
    switch (format) {
        case 'money':
            return money(value as string);
        case 'number':
            return Number(value).toLocaleString('es');
        case 'percent':
            return `${value} %`;
        case 'date':
            return formatDay(String(value));
        case 'link': {
            const link = value as { text: string; href: string };
            if (!allowLink) return link.text;
            return (
                <Link href={link.href} className="text-primary font-mono hover:underline">
                    {link.text}
                </Link>
            );
        }
        default:
            return String(value);
    }
}

export default function ReportsIndex({ reports, current, filters, data }: Props) {
    const can = useCan();
    const linkedColumn = data.columns.find((column) => column.format === 'link');
    const showActions =
        linkedColumn && ((linkedColumn.key === 'loan' && can('prestamos.ver')) || (linkedColumn.key === 'pawn' && can('empenos.ver')));
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const report = reports.find((r) => r.id === current) ?? reports[0];

    const go = (changes: Partial<Props['filters']>) =>
        router.get(route('admin.reports.index'), { ...filters, from, to, ...changes }, { preserveState: true, preserveScroll: true, replace: true });

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title={`Reporte · ${report.name}`} />
            <div className="flex w-full flex-1 flex-col gap-4 p-3 md:p-4">
                <PageHeader
                    icon={BarChart3}
                    title="Reportes"
                    description="Cartera, mora, cobranza, colocación, empeños y caja."
                    actions={
                        can('reportes.exportar') && (
                            <Button variant="outline" asChild>
                                <a href={route('admin.reports.export', { report: current, from: filters.from, to: filters.to })}>
                                    <Download /> Exportar a Excel (CSV)
                                </a>
                            </Button>
                        )
                    }
                />

                <div className="flex gap-2 overflow-x-auto pb-1">
                    {reports.map((r) => (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => go({ report: r.id })}
                            className={cn(
                                'shrink-0 rounded-lg border px-4 py-2 text-left text-sm font-medium transition-colors',
                                r.id === current ? 'border-primary bg-primary/10 text-primary' : 'bg-card hover:bg-muted',
                            )}
                        >
                            {r.name}
                        </button>
                    ))}
                </div>

                <Panel>
                    <div className="flex flex-col gap-3 p-4 md:flex-row md:items-end md:justify-between">
                        <div>
                            <h2 className="font-semibold">{report.name}</h2>
                            <p className="text-muted-foreground text-sm">{report.description}</p>
                        </div>
                        {report.ranged && (
                            <form
                                className="flex flex-wrap items-end gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    go({});
                                }}
                            >
                                <label className="grid gap-1 text-xs">
                                    Desde
                                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
                                </label>
                                <label className="grid gap-1 text-xs">
                                    Hasta
                                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
                                </label>
                                <Button type="submit" className="btn-brand">
                                    Ver
                                </Button>
                            </form>
                        )}
                    </div>
                </Panel>

                <StatGrid cols={data.summary.length >= 4 ? 4 : 3}>
                    {data.summary.map((item) => (
                        <div key={item.label} className="surface rounded-xl p-4 sm:p-4">
                            <p className="text-muted-foreground text-xs sm:text-sm">{item.label}</p>
                            <p className={cn('font-display num mt-1 text-xl font-bold sm:text-2xl', item.tone && toneClass[item.tone])}>
                                {item.value}
                            </p>
                        </div>
                    ))}
                </StatGrid>

                <Panel className="overflow-hidden">
                    <DataTable
                        head={
                            <>
                                {data.columns.map((column) => (
                                    <Th key={column.key} align={['money', 'number', 'percent'].includes(column.format ?? '') ? 'right' : 'left'}>
                                        {column.label}
                                    </Th>
                                ))}
                                {showActions && (
                                    <Th align="right" className="w-px">
                                        Acciones
                                    </Th>
                                )}
                            </>
                        }
                    >
                        {data.rows.map((row, i) => (
                            <tr key={i}>
                                {data.columns.map((column) => (
                                    <Td key={column.key} align={['money', 'number', 'percent'].includes(column.format ?? '') ? 'right' : 'left'}>
                                        {renderCell(row[column.key], column.format, !!showActions)}
                                    </Td>
                                ))}
                                {showActions && (
                                    <Td align="right">
                                        <RowActions>
                                            {!!row[linkedColumn.key] && (
                                                <ViewLink
                                                    label={'Ver ' + linkedColumn.label.toLowerCase()}
                                                    href={(row[linkedColumn.key] as { href: string }).href}
                                                />
                                            )}
                                        </RowActions>
                                    </Td>
                                )}
                            </tr>
                        ))}
                        {data.rows.length === 0 && (
                            <EmptyRow colSpan={data.columns.length + (showActions ? 1 : 0)} text="Sin datos para este reporte." />
                        )}
                    </DataTable>
                </Panel>
            </div>
        </AdminLayout>
    );
}
