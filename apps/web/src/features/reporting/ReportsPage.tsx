import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { reportQuerySchema, type OperationalReport } from '@el-flaco/contracts';
import { reportingService } from '../../services/reporting';
import { useResource } from '../owner/use-resource';
import { ResourceState } from '../owner/OwnerComponents';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { downloadReport } from './export';
import '../../styles/administration.css';
import '../../styles/reporting.css';

const labels = {
  overview: 'Resumen operativo',
  agenda: 'Agenda y servicios',
  clinical: 'Actividad clínica',
  staff: 'Actividad del personal',
  inventory: 'Inventario',
  commerce: 'Ventas y caja',
};
const columnClass = (label: string) => {
  if (label === 'Producto') return 'report-cell-product';
  if (label === 'Indicador') return 'report-cell-indicator';
  if (['Inicio local', 'Vence'].includes(label)) return 'report-cell-date';
  if (
    label.includes('C$') ||
    [
      'Cantidad',
      'Cantidad neta',
      'Física',
      'Apta',
      'Vencida',
      'Mínimo',
      'Saldo',
      'Unidad',
      'Citas',
      'Cajas',
      'Anulaciones',
      'Ventas distintas',
    ].includes(label)
  )
    return 'report-cell-number';
  return 'report-cell-text';
};
function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Managua' }).format(new Date());
}
function ReportBars({ section }: { section: OperationalReport['sections'][number] }) {
  const column = section.columns.findIndex((c) =>
    ['Citas', 'Consultas', 'Aplicaciones', 'Ventas'].includes(c),
  );
  if (
    column < 1 ||
    !section.rows.length ||
    !section.rows.every((r) => /^\d+$/u.test(r[column] ?? ''))
  )
    return null;
  const maximum = Math.max(1, ...section.rows.map((r) => Number(r[column])));
  const extra = ['Especie', 'Certeza'].map((c) => section.columns.indexOf(c)).filter((n) => n > 0);
  return (
    <div className="report-bars" aria-hidden="true">
      <p>Frecuencia · {section.columns[column]} · primeras 12 filas</p>
      {section.rows.slice(0, 12).map((r, i) => (
        <div key={i}>
          <span>
            {[r[0], ...extra.map((n) => r[n])].join(' · ')} · {r[column]}
          </span>
          <div style={{ width: `${(Number(r[column]) / maximum) * 100}%` }} />
        </div>
      ))}
    </div>
  );
}
export function ReportTables({ report }: { report: OperationalReport }) {
  return (
    <div className="report-output">
      <div className="report-print-heading">
        <h2>Clínica y Farmacia Veterinaria El Flaco · Reporte interno</h2>
        <p>
          {report.query.from} — {report.query.to} · America/Managua
        </p>
        <p>Generado: {report.generatedAt}</p>
        {report.filterSummary?.map((f) => (
          <p key={f.label}>
            {f.label}: {f.value}
          </p>
        ))}
      </div>
      {report.sections.map((s) => (
        <section className="report-section" key={s.title}>
          <h2>{s.title}</h2>
          <p>{s.description}</p>
          {s.rows.length ? (
            <div className="report-table-scroll" role="region" aria-label={s.title} tabIndex={0}>
              <table>
                <caption className="sr-only">{s.title}</caption>
                <thead>
                  <tr>
                    {s.columns.map((h) => (
                      <th scope="col" className={columnClass(h)} key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r, j) => (
                    <tr key={j}>
                      {r.map((v, k) => (
                        <td key={k} className={columnClass(s.columns[k] ?? '')}>
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Sin registros para estos filtros.</p>
          )}
          <ReportBars section={s} />
        </section>
      ))}
    </div>
  );
}
export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const defaults = { kind: 'overview', from: today().slice(0, 8) + '01', to: today() };
  const raw: Record<string, string> = params.size ? Object.fromEntries(params) : defaults;
  const parsed = reportQuerySchema.safeParse(raw),
    serialized = parsed.success
      ? new URLSearchParams(
          Object.entries(parsed.data).filter(([, v]) => v !== undefined) as [string, string][],
        ).toString()
      : null;
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) =>
        serialized
          ? reportingService.report(serialized, signal)
          : Promise.reject(
              new Error('Revisa fechas y filtros. El intervalo máximo es de 366 días.'),
            ),
      [serialized],
    ),
  );
  const filters = useResource(
    useCallback((signal: AbortSignal) => reportingService.filters(signal), []),
  );
  const kind = String(raw.kind ?? 'overview');
  return (
    <div className="reports-page">
      <p className="eyebrow">Supervisión · una sucursal</p>
      <h1>Reportes y supervisión</h1>
      <p>Consulta registros de la operación y exporta los mismos resultados que ves en pantalla.</p>
      <nav className="admin-actions" aria-label="Supervisión">
        <Link to="/administracion">Administración</Link>
        <Link to="/administracion/caja">Cajas</Link>
        <Link to="/administracion/caja/ventas">Ventas y anulaciones</Link>
      </nav>
      <form
        className="report-filters"
        key={params.toString()}
        onSubmit={(e) => {
          e.preventDefault();
          const next = new URLSearchParams();
          for (const [key, value] of new FormData(e.currentTarget))
            if (String(value)) next.set(key, String(value));
          setParams(next);
        }}
      >
        <SelectField
          label="Reporte"
          name="kind"
          defaultValue={kind}
          onChange={(e) => {
            const current = new FormData(e.currentTarget.form!);
            setParams({
              kind: e.target.value,
              from: String(current.get('from') || defaults.from),
              to: String(current.get('to') || defaults.to),
            });
          }}
        >
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SelectField>
        <FormField
          label="Desde"
          type="date"
          name="from"
          required
          defaultValue={String(raw.from ?? defaults.from)}
        />
        <FormField
          label="Hasta"
          type="date"
          name="to"
          required
          defaultValue={String(raw.to ?? defaults.to)}
        />
        {['agenda', 'clinical', 'staff'].includes(kind) ? (
          <>
            <SelectField
              key={'vet-' + Boolean(filters.data) + '-' + String(raw.veterinarianId ?? '')}
              label="Veterinario"
              name="veterinarianId"
              defaultValue={String(raw.veterinarianId ?? '')}
            >
              <option value="">Todos</option>
              {filters.data?.veterinarians.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Especie" name="species" defaultValue={String(raw.species ?? '')}>
              <option value="">Todas</option>
              {[
                ['dog', 'Perro'],
                ['cat', 'Gato'],
                ['rabbit', 'Conejo'],
                ['bird', 'Ave'],
                ['hamster', 'Hámster'],
                ['guinea_pig', 'Cobaya'],
                ['tortoise', 'Tortuga'],
                ['other', 'Otra'],
              ].map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField
              key={'service-' + Boolean(filters.data) + '-' + String(raw.serviceId ?? '')}
              label="Servicio"
              name="serviceId"
              defaultValue={String(raw.serviceId ?? '')}
            >
              <option value="">Todos</option>
              {filters.data?.services.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        {['inventory', 'commerce'].includes(kind) ? (
          <SelectField
            key={'category-' + Boolean(filters.data) + '-' + String(raw.categoryId ?? '')}
            label="Categoría de producto"
            name="categoryId"
            defaultValue={String(raw.categoryId ?? '')}
          >
            <option value="">Todas</option>
            {filters.data?.categories.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        <Button type="submit" disabled={kind !== 'overview' && !filters.data}>
          Consultar
        </Button>
      </form>
      {filters.error ? (
        <Notice tone="error">
          No pudimos cargar los filtros.{' '}
          <Button variant="secondary" onClick={filters.reload}>
            Reintentar filtros
          </Button>
        </Notice>
      ) : null}
      <Notice>
        Fechas inclusivas en America/Managua. La actividad profesional no es una evaluación
        automática de calidad médica. Los catálogos de prueba conservan su carácter demostrativo.
        Los nombres y filtros de catálogo usan su clasificación actual; los importes de ventas
        proceden de sus líneas históricas.
      </Notice>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            <div className="admin-actions report-export">
              <Button variant="secondary" onClick={() => downloadReport(resource.data!)}>
                Exportar a Excel (.xml)
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                Imprimir / guardar PDF
              </Button>
              <span>
                Generado{' '}
                {new Date(resource.data.generatedAt).toLocaleString('es-NI', {
                  timeZone: 'America/Managua',
                })}
              </span>
            </div>
            <ReportTables report={resource.data} />
          </>
        ) : null}
      </ResourceState>
    </div>
  );
}
