import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { bookingStatusLabels } from '@el-flaco/contracts';
import { PageBanner } from '../../components/PageBanner';
import { ButtonLink } from '../../components/ui/Button';
import { SelectField } from '../../components/ui/FormField';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { appointmentService } from '../../services/appointments';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { useResource } from '../owner/use-resource';
import { AppointmentCard } from './AppointmentComponents';
import '../../styles/appointments.css';

export function AppointmentsPage({ staff = false }: { staff?: boolean }) {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) =>
        appointmentService.list(staff ? 'veterinarian' : 'owner', query, signal),
      [staff, query],
    ),
  );
  return (
    <>
      {staff ? (
        <div className="appointment-staff-heading">
          <p className="eyebrow">Gestión de solicitudes</p>
          <h1>Mis citas asignadas</h1>
          <p>Revisa las solicitudes asignadas, confirma la atención o propone otro horario.</p>
        </div>
      ) : (
        <PageBanner
          title="Mis citas"
          description="Solicitudes y próximos encuentros para cuidar de tus mascotas."
          variant="compact"
          actions={
            <ButtonLink to="/propietario/citas/nueva">
              <Plus size={18} aria-hidden="true" />
              Solicitar cita
            </ButtonLink>
          }
        />
      )}
      <section className={staff ? 'appointment-section' : 'container section appointment-section'}>
        <div className="appointment-list-tools">
          <SelectField
            label="Filtrar por estado"
            value={params.get('status') ?? 'all'}
            onChange={(event) => setParams({ status: event.target.value })}
          >
            <option value="all">Todos los estados</option>
            {Object.entries(bookingStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <p>Los cambios y cancelaciones del propietario se permiten hasta 24 horas antes.</p>
        </div>
        {!staff ? (
          <Notice>
            Agenda de pruebas. Una solicitud queda pendiente hasta que el veterinario la confirme.
            No se realizan pagos en línea.
          </Notice>
        ) : null}
        <ResourceState {...resource}>
          <div className="appointment-list" aria-label="Listado de citas">
            <p className="owner-result-count">Resultados: {resource.data?.total ?? 0}</p>
            {resource.data?.items.length ? (
              resource.data.items.map((item) => (
                <AppointmentCard key={item.id} item={item} staff={staff} />
              ))
            ) : (
              <EmptyState
                title={staff ? 'No tienes citas en esta vista' : 'Aún no hay citas en esta vista'}
                action={
                  !staff ? (
                    <ButtonLink to="/propietario/citas/nueva">Solicitar una cita</ButtonLink>
                  ) : undefined
                }
              >
                {staff
                  ? 'Las solicitudes asignadas a tu cuenta aparecerán aquí.'
                  : 'Puedes solicitar una cita o cambiar el filtro de estado.'}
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
          </div>
        </ResourceState>
      </section>
    </>
  );
}
