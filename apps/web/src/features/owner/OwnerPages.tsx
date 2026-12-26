import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Bell, CalendarDays, CreditCard, Plus, UserRound } from 'lucide-react';
import { ownerService } from '../../services/owner';
import { useResource } from './use-resource';
import { PetCard, ResourceState, Pagination } from './OwnerComponents';
import { dateLabel } from './format';
import { PageBanner } from '../../components/PageBanner';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { useAuth } from '../auth/context';
import { petSpeciesLabels } from '@el-flaco/contracts';

export function OwnerHome() {
  const { state } = useAuth();
  const resource = useResource(
    useCallback(async (signal: AbortSignal) => {
      const [summary, pets] = await Promise.all([
        ownerService.summary(signal),
        ownerService.pets('status=active&page=1', signal),
      ]);
      return { summary, pets };
    }, []),
  );
  return (
    <>
      <PageBanner
        title="Tu espacio en El Flaco"
        description={`Hola${state.status === 'authenticated' ? `, ${state.user.displayName}` : ''}. Aquí empieza el cuidado de tus mascotas.`}
        variant="compact"
        actions={
          <ButtonLink to="/propietario/mascotas/nueva">
            <Plus size={18} aria-hidden="true" />
            Registrar mascota
          </ButtonLink>
        }
      />
      <ResourceState {...resource}>
        <section className="container section owner-home">
          <div className="owner-section-heading">
            <div>
              <h2>Tus mascotas</h2>
              <p>
                Activas: {resource.data?.summary.activePets ?? 0} · Desactivadas:{' '}
                {resource.data?.summary.inactivePets ?? 0}
              </p>
            </div>
            <Link className="text-link" to="/propietario/mascotas">
              Ver todas
            </Link>
          </div>
          {resource.data?.pets.items.length ? (
            <div className="pet-grid">
              {resource.data.pets.items.slice(0, 3).map((pet) => (
                <PetCard key={pet.id} pet={pet} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Conozcamos a tu primera mascota"
              action={
                <ButtonLink to="/propietario/mascotas/nueva">Registrar una mascota</ButtonLink>
              }
            >
              Guarda sus datos de identificación y sus antecedentes conocidos. Podrás añadir una
              fotografía después.
            </EmptyState>
          )}
          <div className="owner-next">
            <h2>Tu cuenta, a mano</h2>
            <div className="owner-shortcuts">
              <Link to="/propietario/notificaciones">
                <Bell aria-hidden="true" />
                <span>
                  Notificaciones
                  <small>{resource.data?.summary.unreadNotifications ?? 0} sin leer</small>
                </span>
              </Link>
              <Link to="/propietario/perfil">
                <UserRound aria-hidden="true" />
                <span>
                  Mi perfil<small>Datos personales y seguridad</small>
                </span>
              </Link>
              <Link to="/propietario/citas">
                <CalendarDays aria-hidden="true" />
                <span>
                  Mis citas<small>Solicitudes, horarios y seguimiento</small>
                </span>
              </Link>
              <Link to="/propietario/pagos">
                <CreditCard aria-hidden="true" />
                <span>
                  Mis pagos<small>Comprobantes de tus atenciones</small>
                </span>
              </Link>
            </div>
          </div>
          <div className="owner-readiness">
            <h2>El seguimiento de tus mascotas</h2>
            <p>
              Consulta tus solicitudes y citas en Mis citas. Abre el perfil de cada mascota para
              leer su historia clínica, recetas, prevención y resultados publicados por el
              veterinario responsable.
            </p>
          </div>
        </section>
      </ResourceState>
    </>
  );
}
export function PetsPage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const resource = useResource(
    useCallback((signal: AbortSignal) => ownerService.pets(query, signal), [query]),
  );
  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next);
  }
  return (
    <>
      <PageBanner
        title="Mis mascotas"
        description="Cada una tiene su propio perfil y su historial se conserva."
        variant="compact"
        actions={
          <ButtonLink to="/propietario/mascotas/nueva">
            <Plus size={18} aria-hidden="true" />
            Registrar mascota
          </ButtonLink>
        }
      />
      <section className="container section">
        <form
          className="owner-filters"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            set('search', String(new FormData(event.currentTarget).get('search') ?? ''));
          }}
        >
          <FormField
            key={params.get('search')}
            label="Buscar por nombre"
            name="search"
            defaultValue={params.get('search') ?? ''}
            maxLength={80}
          />
          <SelectField
            label="Estado"
            value={params.get('status') ?? 'active'}
            onChange={(event) => set('status', event.target.value)}
          >
            <option value="active">Activas</option>
            <option value="inactive">Desactivadas</option>
            <option value="all">Todas</option>
          </SelectField>
          <SelectField
            label="Filtrar por especie"
            value={params.get('species') ?? ''}
            onChange={(event) => set('species', event.target.value)}
          >
            <option value="">Todas las especies</option>
            {Object.entries(petSpeciesLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
        </form>
      </section>
      <ResourceState {...resource}>
        <section className="container owner-results" aria-label="Resultados de mascotas">
          <p className="owner-result-count">Resultados: {resource.data?.total ?? 0}</p>
          {resource.data?.items.length ? (
            <div className="pet-grid">
              {resource.data.items.map((pet) => (
                <PetCard key={pet.id} pet={pet} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No hay mascotas en esta vista"
              action={<ButtonLink to="/propietario/mascotas/nueva">Registrar mascota</ButtonLink>}
            >
              Prueba otro nombre o cambia el estado. Las desactivadas conservan su perfil.
            </EmptyState>
          )}
          {resource.data ? (
            <Pagination
              {...resource.data}
              onPage={(page) => {
                const next = new URLSearchParams(params);
                next.set('page', String(page));
                setParams(next);
              }}
            />
          ) : null}
        </section>
      </ResourceState>
    </>
  );
}
export function NotificationsPage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const resource = useResource(
    useCallback((signal: AbortSignal) => ownerService.notifications(query, signal), [query]),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function read(id?: string) {
    setBusy(true);
    setError('');
    try {
      const result = id ? await ownerService.readNotification(id) : await ownerService.readAll();
      setMessage(result.message);
      resource.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageBanner
        title="Notificaciones"
        description="Cambios de tu cuenta y de tus mascotas, en un solo lugar."
        variant="compact"
      />
      <section className="container section">
        <div className="owner-section-heading">
          <SelectField
            label="Mostrar notificaciones"
            value={params.get('filter') ?? 'all'}
            onChange={(event) => setParams({ filter: event.target.value })}
          >
            <option value="all">Todas</option>
            <option value="unread">Sin leer</option>
          </SelectField>
          <Button
            variant="secondary"
            disabled={busy || !resource.data?.unread}
            onClick={() => void read()}
          >
            Marcar todas como leídas
          </Button>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {message ? <Notice tone="success">{message}</Notice> : null}
      </section>
      <ResourceState {...resource}>
        <section className="container owner-results">
          {resource.data?.items.length ? (
            <ul className="owner-notifications">
              {resource.data.items.map((item) => (
                <li key={item.id}>
                  <div>
                    <span className="status-badge">{item.readAt ? 'Leída' : 'Sin leer'}</span>
                    <time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time>
                    <h2>{item.title}</h2>
                    <p>{item.message}</p>
                    <Link className="text-link" to={item.href}>
                      Ver registro
                    </Link>
                  </div>
                  {!item.readAt ? (
                    <Button disabled={busy} variant="secondary" onClick={() => void read(item.id)}>
                      Marcar como leída
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Estás al día">
              No hay notificaciones en esta vista. Los cambios que guardes en tu perfil y tus
              mascotas aparecerán aquí.
            </EmptyState>
          )}
          {resource.data ? (
            <Pagination
              {...resource.data}
              onPage={(page) => {
                const next = new URLSearchParams(params);
                next.set('page', String(page));
                setParams(next);
              }}
            />
          ) : null}
        </section>
      </ResourceState>
    </>
  );
}
