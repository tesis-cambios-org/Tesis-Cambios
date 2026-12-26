import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { Brand } from '../components/Brand';
import { ButtonLink } from '../components/ui/Button';
import { ownerNavigation, publicNavigation } from '../app/navigation';
import { useAuth } from '../features/auth/context';
import { roleHome } from '../services/auth';
import {
  PublishedContentProvider,
  PublishedContentStatus,
} from '../features/content/PublishedContentProvider';

export function PortalLayout({ owner = false }: { owner?: boolean }) {
  const [open, setOpen] = useState(false);
  const { state: session } = useAuth();
  const accountPath = session.status === 'authenticated' ? roleHome[session.user.role] : '/acceso';
  const accountLabel = session.status === 'authenticated' ? 'Mi espacio' : 'Iniciar sesión';
  const location = useLocation();
  const liveOwner =
    location.pathname.startsWith('/propietario') &&
    session.status === 'authenticated' &&
    session.user.role === 'owner';
  const toggle = useRef<HTMLButtonElement>(null);
  const navigation = owner
    ? ownerNavigation
    : liveOwner
      ? [
          { to: '/propietario', label: 'Mi espacio' },
          { to: '/propietario/mascotas', label: 'Mis mascotas' },
          { to: '/propietario/citas', label: 'Mis citas' },
          { to: '/propietario/notificaciones', label: 'Notificaciones' },
          { to: '/propietario/pagos', label: 'Pagos' },
          { to: '/propietario/opiniones', label: 'Opiniones y quejas' },
          { to: '/propietario/perfil', label: 'Perfil' },
        ]
      : publicNavigation;
  useEffect(() => {
    if (!open) return;
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);
  return (
    <PublishedContentProvider>
      <div className={`site-shell ${liveOwner ? 'site-shell--owner' : ''}`}>
        <a className="skip-link" href="#main-content">
          Saltar al contenido
        </a>
        <aside className="prototype-strip" aria-label="Información del prototipo">
          <div className="container">
            Prototipo académico · Contenido de demostración{' '}
            <Link to="/base">
              Revisar la base visual <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </aside>
        <header className="site-header">
          <div className="container header-row">
            <Brand />
            <nav
              className="desktop-nav"
              aria-label={
                owner
                  ? 'Portal del propietario de referencia'
                  : liveOwner
                    ? 'Portal del propietario'
                    : 'Principal'
              }
            >
              {navigation.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/' || item.to === '/propietario' || owner}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="header-actions">
              <ButtonLink
                to={owner ? '/base' : liveOwner ? '/seguridad' : accountPath}
                variant="secondary"
              >
                {owner ? 'Salir de la vista' : liveOwner ? 'Mi cuenta' : accountLabel}
              </ButtonLink>
            </div>
            <button
              ref={toggle}
              className="button button--quiet menu-toggle"
              aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={open}
              aria-controls="portal-menu"
              onClick={() => setOpen(!open)}
            >
              <span className="sr-only">Menú</span>
              {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
          <nav
            key={location.pathname}
            id="portal-menu"
            className="mobile-nav"
            aria-label="Navegación móvil"
            hidden={!open}
          >
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/' || item.to === '/propietario' || owner}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to={owner ? '/base' : liveOwner ? '/seguridad' : accountPath}
              onClick={() => setOpen(false)}
            >
              {owner ? 'Salir de la vista' : liveOwner ? 'Mi cuenta' : accountLabel}
            </Link>
          </nav>
        </header>
        <main id="main-content" tabIndex={-1}>
          <PublishedContentStatus />
          <Outlet />
        </main>
        <footer className="site-footer">
          <div className="container footer-main">
            <div>
              <Brand inverse />
              <p>
                Chinandega, Nicaragua.
                <br />
                Cuidado y acompañamiento para quienes son parte de tu familia.
              </p>
            </div>
            <nav aria-label="Pie de página">
              <h2>Explorar</h2>
              {publicNavigation.slice(1).map((item) => (
                <Link key={item.to} to={item.to}>
                  {item.label}
                </Link>
              ))}
            </nav>
            <div>
              <h2>Atención de la clínica</h2>
              <p>
                Horarios y redes sociales pendientes de confirmación.
                <br />
                Solicita una cita desde tu cuenta verificada. Agenda de pruebas.
              </p>
              <Link to="/base">Ver las interfaces de referencia</Link>
            </div>
          </div>
          <div className="container footer-bottom">
            <span>© {new Date().getFullYear()} El Flaco · Prototipo académico</span>
            <div>
              <Link to="/privacidad">Privacidad</Link>
              <Link to="/terminos">Términos</Link>
            </div>
          </div>
        </footer>
      </div>
    </PublishedContentProvider>
  );
}
