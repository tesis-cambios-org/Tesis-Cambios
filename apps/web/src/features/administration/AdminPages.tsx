import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Users,
  PawPrint,
  Package,
  CalendarDays,
  ClipboardList,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { adminService } from '../../services/administration';
import { reportingService } from '../../services/reporting';
import { Button } from '../../components/ui/Button';
import { useResource } from '../owner/use-resource';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { catalogLabels, auditActionLabels, auditEntityLabels } from './admin-model';
import '../../styles/administration.css';
export function AdminHome() {
  return (
    <>
      <p className="eyebrow">Clínica y Farmacia Veterinaria El Flaco</p>
      <h1>Administración operativa</h1>
      <p>
        Organiza las cuentas, la disponibilidad profesional y los catálogos que sostienen la
        atención.
      </p>
      <AdministrativeSummary />
      <div className="admin-home-grid">
        <Link to="/administracion/contenido" className="admin-home-card">
          <ClipboardList aria-hidden="true" size={26} />
          <h2>Contenido público</h2>
          <p>Borradores y publicación explícita de textos institucionales y contacto.</p>
          <span>Abrir →</span>
        </Link>
        <Link to="/administracion/opiniones" className="admin-home-card">
          <Users aria-hidden="true" size={26} />
          <h2>Valoraciones y quejas</h2>
          <p>Moderación explícita y seguimiento privado con historial.</p>
          <span>Abrir →</span>
        </Link>
        <Link to="/administracion/reportes" className="admin-home-card">
          <ClipboardList aria-hidden="true" size={26} />
          <h2>Reportes y supervisión</h2>
          <p>Agenda, inventario, ventas y conciliación con filtros por período.</p>
          <span>Abrir →</span>
        </Link>
        {[
          [
            Users,
            'Personal y permisos',
            'Cuentas de veterinarios, cajeros y administradores.',
            'personal',
          ],
          [
            PawPrint,
            'Propietarios y mascotas',
            'Identificación y estados, con historia conservada.',
            'propietarios',
          ],
          [
            CalendarDays,
            'Invitaciones de personal',
            'Altas verificadas y aceptadas por la persona.',
            'invitaciones',
          ],
          [
            ClipboardList,
            'Servicios y diagnósticos',
            'Catálogos locales, precios opcionales y estados.',
            'catalogos/services',
          ],
          [
            Package,
            'Productos y proveedores',
            'Presentaciones, categorías y configuración de alertas.',
            'catalogos/products',
          ],
          [
            ShieldCheck,
            'Auditoría de cambios',
            'Quién cambió cada registro, cuándo y por qué.',
            'auditoria',
          ],
          [
            Package,
            'Inventario y lotes',
            'Existencias aptas, reposiciones, alertas y movimientos trazables.',
            'inventario',
          ],
          [
            Wallet,
            'Cajas y ventas',
            'Sesiones de caja, comprobantes y anulaciones autorizadas.',
            'caja',
          ],
        ].map(([Icon, title, description, path]) => {
          const Mark = Icon as typeof Users;
          return (
            <Link key={String(path)} to={'/administracion/' + path} className="admin-home-card">
              <Mark aria-hidden="true" size={26} />
              <h2>{String(title)}</h2>
              <p>{String(description)}</p>
              <span>Abrir →</span>
            </Link>
          );
        })}
      </div>
      <section className="admin-panel">
        <h2>Catálogos</h2>
        <nav className="admin-catalog-nav" aria-label="Catálogos administrativos">
          {Object.entries(catalogLabels).map(([kind, label]) => (
            <Link key={kind} to={'/administracion/catalogos/' + kind}>
              {label}
            </Link>
          ))}
        </nav>
      </section>
      <Notice>
        Catálogos y horarios de prueba no confirman información institucional. Las existencias
        proceden de movimientos registrados. Los comprobantes son internos y no tienen validez
        fiscal.
      </Notice>
    </>
  );
}
function AdministrativeSummary() {
  const resource = useResource(
    useCallback((signal: AbortSignal) => {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Managua' }).format(
        new Date(),
      );
      return reportingService.report(
        new URLSearchParams({
          kind: 'overview',
          from: today.slice(0, 8) + '01',
          to: today,
        }).toString(),
        signal,
      );
    }, []),
  );
  return (
    <section className="admin-dashboard" aria-label="Resumen administrativo">
      <div className="admin-actions">
        <h2>Operación del mes</h2>
        <Button variant="secondary" onClick={resource.reload}>
          Actualizar indicadores
        </Button>
        <Link to="/administracion/reportes">Ver reportes y filtros</Link>
      </div>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            <p>
              Del {resource.data.query.from} al {resource.data.query.to}, America/Managua. Cuentas,
              mascotas y alertas de inventario reflejan el estado actual.
            </p>
            <div className="admin-dashboard-grid">
              {resource.data.sections[0]?.rows.map((row) => (
                <article key={row[0]}>
                  <span>{row[0]}</span>
                  <strong>{row[1]}</strong>
                </article>
              ))}
            </div>
            <div className="admin-home-grid">
              {resource.data.sections.slice(1).map((s) => (
                <article className="admin-panel" key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.description}</p>
                  {s.rows.length ? (
                    <dl>
                      {s.rows.map((r, i) => (
                        <div className="admin-dashboard-row" key={i}>
                          <dt>{r[0]}</dt>
                          <dd>{r[1]}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p>Sin registros en este período.</p>
                  )}
                </article>
              ))}
            </div>
          </>
        ) : null}
      </ResourceState>
    </section>
  );
}
export function AdminAuditPage() {
  const [query, setQuery] = useSearchParams(),
    page = Math.max(1, Number(query.get('page')) || 1);
  const r = useResource(
    useCallback((signal: AbortSignal) => adminService.audit('page=' + page, signal), [page]),
  );
  return (
    <>
      <p className="eyebrow">Trazabilidad administrativa</p>
      <h1>Auditoría de cambios</h1>
      <p>
        Actor, acción, registro y motivo. Las instantáneas se conservan en servidor sin exponer
        contenido clínico.
      </p>
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <ol className="admin-audit">
            {r.data.items.map((x) => (
              <li key={x.id}>
                <strong>{x.actorName}</strong>
                <p>
                  {auditActionLabels[x.action] ?? x.action} ·{' '}
                  {auditEntityLabels[x.entity] ?? x.entity}
                </p>
                <p>{x.reason}</p>
                <small>Registro {x.entityId}</small>
                <time dateTime={x.createdAt}>
                  {new Date(x.createdAt).toLocaleString('es-NI', { timeZone: 'America/Managua' })}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState title="Sin cambios administrativos">
            Las operaciones completadas aparecerán aquí.
          </EmptyState>
        )}
        {r.data ? (
          <Pagination
            page={page}
            total={r.data.total}
            pageSize={20}
            onPage={(p) => setQuery({ page: String(p) })}
          />
        ) : null}
      </ResourceState>
    </>
  );
}
