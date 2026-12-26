import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  bookingActionSchema,
  bookingStatusLabels,
  bookingUrgencyLabels,
  type Booking,
  type BookingAction,
} from '@el-flaco/contracts';
import { appointmentService } from '../../services/appointments';
import { PageBanner } from '../../components/PageBanner';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Notice, LoadingState } from '../../components/ui/Feedback';
import { Dialog } from '../../components/ui/Dialog';
import { ResourceState } from '../owner/OwnerComponents';
import { useResource } from '../owner/use-resource';
import { SlotChoices } from './AppointmentComponents';
import { appointmentDate, localDateToday } from './format';
import '../../styles/appointments.css';
import { ClinicalAppointmentActions } from '../clinical/ConsultationPage';

const actionLabels: Record<BookingAction['action'], string> = {
  confirm: 'Confirmar cita',
  reject: 'Rechazar solicitud',
  cancel: 'Cancelar cita',
  reschedule: 'Cambiar horario',
  propose: 'Proponer otro horario',
  accept_proposal: 'Aceptar propuesta',
  decline_proposal: 'Conservar horario original',
};

export default function AppointmentDetail({ staff = false }: { staff?: boolean }) {
  const { id = '' } = useParams();
  const role = staff ? 'veterinarian' : 'owner';
  const resource = useResource(
    useCallback((signal: AbortSignal) => appointmentService.get(role, id, signal), [role, id]),
  );
  const [message, setMessage] = useState('');
  return (
    <>
      {staff ? (
        <div className="appointment-staff-heading">
          <p className="eyebrow">Gestión de solicitudes</p>
          <h1>Detalle de cita</h1>
        </div>
      ) : (
        <PageBanner
          title="Detalle de tu cita"
          description="Consulta el estado, el horario y los cambios de esta solicitud."
          variant="compact"
        />
      )}
      <section className={staff ? 'appointment-section' : 'container section appointment-section'}>
        <div className="appointment-list-tools">
          <Link className="text-link" to={staff ? '/veterinario/citas' : '/propietario/citas'}>
            Volver a mis citas
          </Link>
          <Button variant="secondary" onClick={resource.reload}>
            Actualizar estado
          </Button>
        </div>
        {message ? <Notice tone="success">{message}</Notice> : null}
        {!staff && resource.data?.status === 'completed' ? (
          <Link
            className="button button--secondary"
            to={'/propietario/opiniones?kind=review&cita=' + encodeURIComponent(resource.data.code)}
          >
            Valorar esta atención
          </Link>
        ) : null}
        {staff &&
        resource.data &&
        ['confirmed', 'in_consultation', 'completed'].includes(resource.data.status) ? (
          <ClinicalAppointmentActions item={resource.data} changed={resource.reload} />
        ) : null}
        <ResourceState {...resource}>
          {resource.data ? (
            <DetailContent
              key={id}
              item={resource.data}
              staff={staff}
              changed={() => {
                setMessage('La cita se actualizó.');
                resource.reload();
              }}
            />
          ) : null}
        </ResourceState>
      </section>
    </>
  );
}
function DetailContent({
  item,
  staff,
  changed,
}: {
  item: Booking;
  staff: boolean;
  changed: () => void;
}) {
  const [action, setAction] = useState<BookingAction['action'] | null>(null);
  const [date, setDate] = useState('');
  const [hour, setHour] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const form = useRef<HTMLFormElement>(null);
  const attempt = useRef<{ serialized: string; key: string } | null>(null);
  const role = staff ? 'veterinarian' : 'owner';
  const newSlot = action === 'reschedule' || action === 'propose';
  const needsReason = action === 'reject' || action === 'cancel' || action === 'propose';
  const available = useResource(
    useCallback(
      (signal: AbortSignal) => {
        if (!newSlot || !date) return Promise.resolve(null);
        return appointmentService.changeAvailability(role, item.id, date, signal);
      },
      [newSlot, date, role, item.id],
    ),
  );
  function open(next: BookingAction['action']) {
    setAction(next);
    setDate('');
    setHour(null);
    setError('');
    setErrors({});
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setErrors({});
    const data = new FormData(event.currentTarget);
    const parsed = bookingActionSchema.safeParse({
      action,
      version: item.version,
      ...(needsReason ? { reason: data.get('reason') } : {}),
      ...(newSlot ? { date, hour: hour ?? -1 } : {}),
    });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) errors[String(issue.path[0])] = issue.message;
      setErrors(errors);
      setError('Revisa los campos indicados.');
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (
      newSlot &&
      (available.loading || !available.data?.slots.some((slot) => slot.hour === hour))
    ) {
      setError('Selecciona un horario disponible.');
      return;
    }
    const serialized = JSON.stringify(parsed.data);
    if (attempt.current?.serialized !== serialized)
      attempt.current = { serialized, key: crypto.randomUUID() };
    setBusy(true);
    try {
      await appointmentService.act(role, item.id, parsed.data, attempt.current!.key);
      setAction(null);
      changed();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <article className="appointment-detail">
        <header>
          <span className="eyebrow">{item.code}</span>
          <span className="status-badge">{bookingStatusLabels[item.status]}</span>
          <h2>{item.petName}</h2>
          <p>{item.serviceName}</p>
        </header>
        {item.demonstration ? (
          <p className="demo-label">Agenda y catálogo de pruebas · sin tarifas confirmadas</p>
        ) : null}
        {!item.petActive ? (
          <Notice>
            La mascota está desactivada. Esta cita se conserva; no se canceló automáticamente.
            Reactívala para solicitar otro horario.
          </Notice>
        ) : null}
        <dl className="appointment-data">
          <div>
            <dt>Horario original · Managua</dt>
            <dd>
              <time dateTime={item.startsAt}>{appointmentDate(item.startsAt)}</time>
              <small>Duración del bloque: 1 hora</small>
            </dd>
          </div>
          <div>
            <dt>Veterinario</dt>
            <dd>{item.veterinarianName}</dd>
          </div>
          <div>
            <dt>Urgencia percibida</dt>
            <dd>{bookingUrgencyLabels[item.urgency]}</dd>
          </div>
          <div>
            <dt>Motivo</dt>
            <dd>{item.reason}</dd>
          </div>
          {item.observations ? (
            <div>
              <dt>Síntomas u observaciones declaradas</dt>
              <dd>{item.observations}</dd>
            </div>
          ) : null}
          {item.resolutionReason ? (
            <div>
              <dt>Motivo de resolución</dt>
              <dd>{item.resolutionReason}</dd>
            </div>
          ) : null}
        </dl>
        {item.status === 'pending' && item.pendingUntil ? (
          <Notice>
            Solicitud pendiente de confirmación. La reserva temporal vence el{' '}
            {appointmentDate(item.pendingUntil)}. Si vence, la cita se cancela conservando su
            historial.
          </Notice>
        ) : null}
        {item.proposal ? (
          <section className="appointment-proposal">
            <h3>El veterinario propone otro horario</h3>
            <p>{appointmentDate(item.proposal.startsAt)}</p>
            <p>{item.proposal.reason}</p>
            <p>
              Responde antes del {appointmentDate(item.proposal.expiresAt)}. Si rechazas el cambio o
              vence la propuesta, se conserva la cita original con su estado y vencimiento previos.
            </p>
            {!staff && item.canRespond ? (
              <div className="owner-form-actions">
                <Button onClick={() => open('accept_proposal')}>Aceptar propuesta</Button>
                <Button variant="secondary" onClick={() => open('decline_proposal')}>
                  Conservar horario original
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}
        <div className="owner-form-actions">
          {staff && item.status === 'pending' ? (
            <>
              <Button onClick={() => open('confirm')}>Confirmar cita</Button>
              <Button variant="secondary" onClick={() => open('reject')}>
                Rechazar solicitud
              </Button>
            </>
          ) : null}
          {staff && ['pending', 'confirmed'].includes(item.status) && item.petActive ? (
            <Button variant="secondary" onClick={() => open('propose')}>
              Proponer otro horario
            </Button>
          ) : null}
          {!staff && item.canChange ? (
            <>
              <Button variant="secondary" onClick={() => open('cancel')}>
                Cancelar cita
              </Button>
              {['pending', 'confirmed'].includes(item.status) && item.petActive ? (
                <Button onClick={() => open('reschedule')}>Cambiar horario</Button>
              ) : null}
            </>
          ) : null}
        </div>
        {!staff &&
        ['pending', 'confirmed', 'rescheduling_pending'].includes(item.status) &&
        !item.canChange ? (
          <Notice>
            Faltan menos de 24 horas o la cita ya comenzó. Para cambios o cancelaciones, contacta
            directamente a la clínica. Sus datos de contacto están pendientes de confirmar en{' '}
            <Link to="/contacto">Contacto</Link>.
          </Notice>
        ) : null}
        {item.urgency === 'emergency' ? (
          <Notice tone="error">
            Esta solicitud no garantiza atención inmediata. Ante una emergencia, contacta
            directamente a una clínica veterinaria; la plataforma no realiza diagnósticos.
          </Notice>
        ) : null}
      </article>
      <section className="appointment-history">
        <h2>Historial de la solicitud</h2>
        <ol>
          {item.history.map((event) => (
            <li key={event.id}>
              <time dateTime={event.createdAt}>{appointmentDate(event.createdAt)}</time>
              <p>{event.message}</p>
            </li>
          ))}
        </ol>
      </section>
      <Dialog
        open={!!action}
        onClose={() => {
          if (!busy) setAction(null);
        }}
        title={action ? actionLabels[action] : 'Actualizar cita'}
      >
        <form
          ref={form}
          onSubmit={(event) => void submit(event)}
          noValidate
          className="appointment-action-form"
        >
          <p>
            {item.code} · {item.petName}
          </p>
          {action === 'reschedule' ? (
            <p>
              El nuevo horario necesitará confirmación veterinaria. Al guardar se liberará el
              anterior.
            </p>
          ) : action === 'propose' ? (
            <p>
              El propietario deberá aceptar el cambio. Mientras responde, se reservarán ambos
              horarios.
            </p>
          ) : action === 'cancel' ? (
            <p>Se liberarán los horarios reservados. El registro y su historial se conservarán.</p>
          ) : action === 'accept_proposal' ? (
            <p>Se confirmará el nuevo horario y se liberará el original.</p>
          ) : action === 'decline_proposal' ? (
            <p>Se conservará el horario original y su estado previo.</p>
          ) : null}
          {error ? (
            <Notice tone="error">
              {error} <span>Si la cita cambió, cierra este diálogo y actualiza el estado.</span>
            </Notice>
          ) : null}
          {newSlot ? (
            <>
              <FormField
                label="Nueva fecha"
                name="date"
                required
                type="date"
                min={localDateToday()}
                value={date}
                error={errors.date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setHour(null);
                }}
              />
              {available.loading ? (
                <LoadingState>Consultando horarios…</LoadingState>
              ) : available.error ? (
                <>
                  <Notice tone="error">{available.error}</Notice>
                  <Button variant="secondary" onClick={available.reload}>
                    Reintentar disponibilidad
                  </Button>
                </>
              ) : available.data?.slots.length ? (
                <SlotChoices
                  slots={available.data.slots}
                  value={hour}
                  onChange={setHour}
                  error={errors.hour ? 'Selecciona un horario disponible.' : undefined}
                />
              ) : date ? (
                <p>No hay horarios disponibles en esta fecha.</p>
              ) : null}
              {errors.hour && !available.data?.slots.length ? (
                <p className="field-error">Selecciona un horario disponible.</p>
              ) : null}
            </>
          ) : null}
          {needsReason ? (
            <div className="form-field">
              <label htmlFor="appointment-action-reason">Motivo (obligatorio)</label>
              <textarea
                id="appointment-action-reason"
                name="reason"
                required
                minLength={5}
                maxLength={1000}
                rows={3}
                aria-invalid={!!errors.reason}
                aria-describedby={errors.reason ? 'action-reason-error' : undefined}
              />
              {errors.reason ? (
                <p className="field-error" id="action-reason-error">
                  {errors.reason}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="owner-form-actions">
            <Button type="submit" disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar cambio'}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>
              Volver sin cambios
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
