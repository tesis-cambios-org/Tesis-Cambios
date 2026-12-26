import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { ArrowLeft, Menu, X, PanelLeft } from 'lucide-react';
import type { Role } from '@el-flaco/contracts';
import { Brand } from '../components/Brand';
import { ButtonLink } from '../components/ui/Button';
import { EmptyState, Notice, StatusBadge } from '../components/ui/Feedback';
import { operationalNavigation, roleLabels, rolePaths } from '../app/navigation';

type OperationalRole = Exclude<Role, 'owner'>;
export default function OperationalLayout({ role }: { role: OperationalRole }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const base = `/base/${rolePaths[role]}`;
  const items = operationalNavigation[role];
  const current = items.find(([, suffix]) => `${base}${suffix}` === pathname);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);
  return (
    <div className={`operational-shell ${open ? 'operational-shell--open' : ''}`}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <header className="operational-header">
        <button
          ref={toggle}
          className="button button--quiet operational-toggle"
          aria-label={open ? 'Cerrar navegación' : 'Abrir navegación'}
          aria-expanded={open}
          aria-controls="operational-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <span>{roleLabels[role]}</span>
        <StatusBadge>Vista de referencia</StatusBadge>
      </header>
      <aside className="operational-sidebar" id="operational-nav">
        <Brand inverse />
        <p className="sidebar-label">{roleLabels[role]}</p>
        <nav aria-label={`Panel de ${roleLabels[role]}`}>
          {items.map(([title, suffix]) => (
            <NavLink key={suffix} to={`${base}${suffix}`} end onClick={() => setOpen(false)}>
              <PanelLeft size={18} aria-hidden="true" />
              {title}
            </NavLink>
          ))}
        </nav>
        <Link className="sidebar-back" to="/base">
          <ArrowLeft size={18} aria-hidden="true" />
          Volver a la base visual
        </Link>
      </aside>
      <div className="operational-workspace">
        <main id="main-content" tabIndex={-1} className="operational-main">
          <div className="operational-title">
            <div>
              <h1 tabIndex={-1}>{current?.[0] ?? 'Página no encontrada'}</h1>
              <p>Una estructura de trabajo clara para la operación diaria.</p>
            </div>
            <ButtonLink to="/base" variant="secondary">
              Salir de la vista
            </ButtonLink>
          </div>
          <Notice>
            Esta vista muestra el layout de {roleLabels[role].toLowerCase()}. No hay una sesión
            iniciada, datos operativos ni acciones de negocio habilitadas.
          </Notice>
          <EmptyState
            title={current ? 'Todo empieza con una buena base' : 'La sección solicitada no existe'}
            action={
              <ButtonLink to="/base" variant="secondary">
                Volver a la base visual
              </ButtonLink>
            }
          >
            {current
              ? 'La navegación, los controles y el espacio de trabajo están preparados. Las funcionalidades se incorporarán en la fase correspondiente.'
              : 'Usa la navegación del panel para volver a una vista disponible.'}
          </EmptyState>
        </main>
        <footer className="operational-footer">El Flaco · Prototipo académico · Fase 1</footer>
      </div>
    </div>
  );
}
