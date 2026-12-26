import { useCallback, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { CalendarDays, ClipboardList, PawPrint, Stethoscope } from 'lucide-react';
import {
  bookingStatusLabels,
  petSpeciesLabels,
  type BookingStatus,
  type ConsultationContent,
} from '@el-flaco/contracts';
import { clinicalService } from '../../services/clinical';
import { ResourceState } from '../owner/OwnerComponents';
import { useResource } from '../owner/use-resource';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/PageBanner';
import { appointmentDate, localDateToday } from '../appointments/format';
import '../../styles/clinical.css';
const clinicalDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Managua',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clinicalDayHeading = new Intl.DateTimeFormat('es-NI', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const clinicalHour = new Intl.DateTimeFormat('es-NI', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Managua',
});

export function ClinicalDashboard() {
  const resource = useResource(
    useCallback((signal: AbortSignal) => clinicalService.dashboard(signal), []),
  );
  return (
    <>
      <p className="eyebrow">Tu jornada · El Flaco</p>
      <h1>Panel veterinario</h1>
      <p>Agenda, pacientes y atenciones bajo tu responsabilidad.</p>
      <ResourceState {...resource}>
        {resource.data ? (
          <div className="clinical-metrics">
            {[
              [Stethoscope, resource.data.consultations, 'Consultas finalizadas'],
              [PawPrint, resource.data.uniquePatients, 'Mascotas atendidas'],
              [ClipboardList, resource.data.pending, 'Solicitudes pendientes'],
              [CalendarDays, resource.data.upcoming, 'Citas próximas'],
            ].map(([Icon, value, label]) => {
              const Mark = Icon as typeof PawPrint;
              return (
                <article key={String(label)}>
                  <Mark aria-hidden="true" size={22} />
                  <strong>{String(value)}</strong>
                  <span>{String(label)}</span>
                </article>
              );
            })}
          </div>
        ) : null}
      </ResourceState>
      <div className="clinical-shortcuts">
        <Link className="button button--primary" to="/veterinario/agenda">
          Abrir agenda
        </Link>
        <Link className="button button--secondary" to="/veterinario/citas">
          Revisar solicitudes
        </Link>
        <Link className="button button--secondary" to="/veterinario/pacientes">
          Buscar paciente
        </Link>
      </div>
      {resource.data && !resource.loading && !resource.error ? (
        <div className="clinical-note">
          <h2>Valoración promedio</h2>
          <p>
            {resource.data?.averageRating == null
              ? 'Aún no hay valoraciones aprobadas.'
              : `${resource.data.averageRating.toFixed(2)} de 5 · ${resource.data.ratingsCount} valoraciones aprobadas.`}{' '}
            Solo opiniones aprobadas por administración. No es una evaluación automática de calidad
            médica.
          </p>
        </div>
      ) : null}
    </>
  );
}
export function ClinicalCalendar() {
  const [date, setDate] = useState(localDateToday());
  const [view, setView] = useState('day');
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) => clinicalService.calendar(date, view, signal),
      [date, view],
    ),
  );
  return (
    <>
      <p className="eyebrow">Agenda profesional</p>
      <h1>Tu calendario</h1>
      <div className="clinical-filters">
        <FormField
          label="Fecha de referencia"
          type="date"
          required
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
        <SelectField
          label="Vista del calendario"
          value={view}
          onChange={(e) => setView(e.target.value)}
        >
          <option value="day">Día</option>
          <option value="week">Semana</option>
          <option value="month">Mes</option>
        </SelectField>
        <Button variant="secondary" onClick={resource.reload}>
          Actualizar agenda
        </Button>
      </div>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            <p>
              Del{' '}
              {new Intl.DateTimeFormat('es-NI', { dateStyle: 'medium', timeZone: 'UTC' }).format(
                new Date(resource.data.from + 'T12:00:00Z'),
              )}{' '}
              al{' '}
              {new Intl.DateTimeFormat('es-NI', { dateStyle: 'medium', timeZone: 'UTC' }).format(
                new Date(new Date(resource.data.to + 'T12:00:00Z').getTime() - 86400000),
              )}
              . Hora de Managua.
            </p>
            {!resource.data.items.length ? (
              <EmptyState title="Sin citas en este período">
                Cambia la fecha o revisa las solicitudes pendientes.
              </EmptyState>
            ) : null}
            <CalendarGrid data={resource.data} view={view} />
          </>
        ) : null}
      </ResourceState>
    </>
  );
}
function CalendarGrid({
  data,
  view,
}: {
  data: Awaited<ReturnType<typeof clinicalService.calendar>>;
  view: string;
}) {
  const days: string[] = [];
  const cursor = new Date(data.from + 'T12:00:00Z');
  while (cursor.toISOString().slice(0, 10) < data.to && days.length < 31) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const leading = view === 'month' ? (new Date(data.from + 'T12:00:00Z').getUTCDay() + 6) % 7 : 0;
  const grouped = new Map<string, typeof data.items>();
  for (const item of data.items) {
    const day = clinicalDay.format(new Date(item.startsAt));
    const entries = grouped.get(day) ?? [];
    entries.push(item);
    grouped.set(day, entries);
  }
  return (
    <div
      className={'clinical-calendar clinical-calendar--' + view}
      aria-label="Calendario de citas"
    >
      {Array.from({ length: leading }, (_, i) => (
        <div className="clinical-calendar-spacer" aria-hidden="true" key={'space' + i} />
      ))}
      {days.map((day) => {
        const entries = grouped.get(day) ?? [];
        return (
          <section className="clinical-calendar-day" key={day}>
            <h2>
              <time dateTime={day}>{clinicalDayHeading.format(new Date(day + 'T12:00:00Z'))}</time>
            </h2>
            {entries.length ? (
              <ul>
                {entries.map((item) => (
                  <li key={item.id}>
                    <time dateTime={item.startsAt}>
                      {clinicalHour.format(new Date(item.startsAt))}
                    </time>
                    <h3>{item.petName}</h3>
                    <p>
                      {item.code} · {bookingStatusLabels[item.status as BookingStatus]}
                    </p>
                    <Link
                      className="text-link"
                      to={
                        item.consultationId
                          ? '/veterinario/consultas/' + item.consultationId
                          : '/veterinario/citas/' + item.id
                      }
                    >
                      {item.consultationId ? 'Abrir consulta' : 'Ver cita'}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Sin citas</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
export function ClinicalPatients() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const query = params.toString();
  const resource = useResource(
    useCallback((signal: AbortSignal) => clinicalService.patients(query, signal), [query]),
  );
  return (
    <>
      <p className="eyebrow">Pacientes asignados</p>
      <h1>Pacientes y expedientes</h1>
      <p>
        El expediente completo está disponible con una cita confirmada o en consulta. Después
        conservas acceso a tus propias atenciones.
      </p>
      <form
        className="clinical-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ search });
        }}
      >
        <FormField
          label="Nombre de la mascota"
          maxLength={80}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="submit">Buscar paciente</Button>
      </form>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            {resource.data.items.length ? (
              <ul className="clinical-list">
                {resource.data.items.map((p) => (
                  <li key={p.id}>
                    <h2>{p.name}</h2>
                    <p>
                      {petSpeciesLabels[p.species as keyof typeof petSpeciesLabels]} ·{' '}
                      {p.active ? 'Activa' : 'Desactivada'} ·{' '}
                      {p.canReadFullHistory ? 'Expediente por asignación' : 'Solo tus consultas'}
                    </p>
                    <Link className="text-link" to={'/veterinario/pacientes/' + p.id}>
                      Abrir expediente
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Sin pacientes en esta búsqueda">
                Aquí aparecerán tus asignaciones y mascotas atendidas.
              </EmptyState>
            )}
            <nav className="clinical-filters" aria-label="Páginas de pacientes">
              <Button
                variant="secondary"
                disabled={resource.data.page <= 1}
                onClick={() =>
                  setParams({
                    search: params.get('search') ?? '',
                    page: String(resource.data!.page - 1),
                  })
                }
              >
                Anterior
              </Button>
              <span>
                Página {resource.data.page} · {resource.data.total} pacientes
              </span>
              <Button
                variant="secondary"
                disabled={resource.data.page * 12 >= resource.data.total}
                onClick={() =>
                  setParams({
                    search: params.get('search') ?? '',
                    page: String(resource.data!.page + 1),
                  })
                }
              >
                Siguiente
              </Button>
            </nav>
          </>
        ) : null}
      </ResourceState>
    </>
  );
}
export function ClinicalPatient() {
  const { id = '' } = useParams();
  const resource = useResource(
    useCallback((signal: AbortSignal) => clinicalService.history(id, signal), [id]),
  );
  return (
    <>
      <Link className="text-link" to="/veterinario/pacientes">
        Volver a pacientes
      </Link>
      <h1>Expediente clínico</h1>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            <h2>{resource.data.patient.name}</h2>
            <p>
              {resource.data.patient.canReadFullHistory
                ? 'Acceso al expediente completo por asignación vigente.'
                : 'Acceso limitado a tus propias consultas.'}
            </p>
            {resource.data.patient.canReadFullHistory ? (
              <dl className="clinical-definition">
                <dt>Alergias declaradas</dt>
                <dd>{resource.data.patient.allergies || 'Sin datos declarados'}</dd>
                <dt>Antecedentes del propietario</dt>
                <dd>{resource.data.patient.observations || 'Sin datos declarados'}</dd>
              </dl>
            ) : (
              <p>
                Los antecedentes actuales declarados por el propietario requieren una asignación
                vigente.
              </p>
            )}
            {resource.data.items.length ? (
              <ul className="clinical-list">
                {resource.data.items.map((c) => (
                  <li key={c.id}>
                    <h2>{c.code}</h2>
                    <p>
                      {appointmentDate(c.startedAt)} · {c.veterinarianName} ·{' '}
                      {c.status === 'completed' ? 'Finalizada' : 'En consulta'}
                    </p>
                    <Link className="text-link" to={'/veterinario/consultas/' + c.id}>
                      Ver atención y documentos
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Sin consultas registradas">
                Puedes iniciar la atención desde la cita confirmada cuando llegue su horario.
              </EmptyState>
            )}
          </>
        ) : null}
      </ResourceState>
    </>
  );
}
export function ClinicalContent({
  content,
}: {
  content: Partial<Omit<ConsultationContent, 'internalNotes'>>;
}) {
  return (
    <div className="clinical-content">
      {(['reason', 'symptoms', 'observations', 'treatment', 'recommendations'] as const).map(
        (field, i) =>
          content[field] ? (
            <div key={field}>
              <h3>
                {['Motivo', 'Síntomas', 'Observaciones', 'Tratamiento', 'Recomendaciones'][i]}
              </h3>
              <p>{content[field]}</p>
            </div>
          ) : null,
      )}
      {content.priority ? (
        <p>
          Prioridad clínica:{' '}
          {
            { low: 'Baja', normal: 'Normal', high: 'Alta', emergency: 'Emergencia' }[
              content.priority
            ]
          }
        </p>
      ) : null}
      {content.weightKg != null ? <p>Peso: {content.weightKg} kg</p> : null}
      {content.temperatureC != null ? <p>Temperatura: {content.temperatureC} °C</p> : null}
      {content.followUpOn ? <p>Seguimiento: {content.followUpOn}</p> : null}
      {content.diagnoses?.length ? (
        <>
          <h3>Diagnósticos profesionales</h3>
          <ul>
            {content.diagnoses.map((d, i) => (
              <li key={i}>
                {d.certainty === 'preliminary' ? 'Preliminar' : 'Definitivo'} ·{' '}
                {d.name || 'Diagnóstico registrado'}
                {d.detail ? ' · ' + d.detail : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {content.procedures?.length ? (
        <>
          <h3>Procedimientos realizados</h3>
          <ul>
            {content.procedures.map((p, i) => (
              <li key={i}>
                {p.name || 'Procedimiento de catálogo'} · Cantidad {p.quantity}
                {p.observations ? ' · ' + p.observations : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {content.prescription?.length ? (
        <>
          <h3>Receta</h3>
          <ol>
            {content.prescription.map((p, i) => (
              <li key={i}>
                <strong>{p.medication}</strong>
                <p>
                  {p.dose} · {p.route} · {p.frequency} · {p.duration}
                </p>
                <p>
                  Cantidad: {p.quantity} {p.unit}. {p.instructions}
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {content.prevention?.length ? (
        <>
          <h3>Vacunación y desparasitación</h3>
          <ul>
            {content.prevention.map((p, i) => (
              <li key={i}>
                <strong>{p.name}</strong> · {p.kind === 'vaccine' ? 'Vacuna' : 'Desparasitación'} ·
                Lote {p.lot}
                <p>
                  Aplicación {p.appliedOn} · Próxima dosis {p.nextDoseOn ?? 'No indicada'}
                </p>
                <p>{p.observations}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {content.examRequests?.length ? (
        <>
          <h3>Exámenes solicitados</h3>
          <ul>
            {content.examRequests.map((e, i) => (
              <li key={i}>
                {e.type} · {e.observations}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
export function PublishedClinicalPage() {
  const { id = '', section = 'history' } = useParams();
  const titles: Record<string, string> = {
    history: 'Historia clínica',
    prescriptions: 'Recetas',
    vaccines: 'Vacunación y desparasitación',
    exams: 'Exámenes y resultados',
  };
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) => clinicalService.published(id, section, signal),
      [id, section],
    ),
  );
  return (
    <>
      <PageBanner
        title={titles[section] ?? 'Documentos clínicos'}
        description="Documentos publicados por el veterinario responsable de tu mascota."
        variant="compact"
      />
      <section className="container section">
        <p className="clinical-print-disclaimer">
          Prototipo académico · Documento de prueba. No constituye una atención clínica real.
        </p>
        <div className="clinical-actions">
          <Link className="text-link" to={'/propietario/mascotas/' + id}>
            Volver a mi mascota
          </Link>
          {!resource.loading && resource.data?.items.length ? (
            <Button variant="secondary" onClick={() => window.print()}>
              Imprimir / guardar PDF
            </Button>
          ) : null}
        </div>
        <ResourceState {...resource}>
          {resource.data?.items.length ? (
            <>
              <div className="clinical-list">
                {resource.data.items.map((item) => (
                  <article key={item.id}>
                    <h2>
                      {item.petName} · {item.code}
                    </h2>
                    <p>
                      {item.veterinarianName} · Atención {appointmentDate(item.completedAt)}
                    </p>
                    <p>
                      Publicado {appointmentDate(item.publishedAt)} · Versión {item.version}
                    </p>
                    <ClinicalContent content={item.content} />
                    {item.results.map((r) => (
                      <div key={r.id}>
                        <h3>{r.type}</h3>
                        <p>
                          {r.performedOn} · {r.observations}
                        </p>
                        <a className="text-link" href={clinicalService.file('owner', r.id)}>
                          Descargar {r.filename}
                        </a>
                      </div>
                    ))}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <EmptyState title="Sin documentos publicados">
              Solo aparecen los registros que tu veterinario haya autorizado para tu cuenta.
            </EmptyState>
          )}
        </ResourceState>
      </section>
    </>
  );
}
