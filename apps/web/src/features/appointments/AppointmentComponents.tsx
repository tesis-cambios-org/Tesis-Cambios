import { bookingStatusLabels, type Booking } from '@el-flaco/contracts';
import { Link } from 'react-router';
import { CalendarDays, ArrowRight } from 'lucide-react';
import { useId } from 'react';
import { appointmentDate, hourLabel } from './format';
export function AppointmentCard({ item, staff = false }: { item: Booking; staff?: boolean }) {
  return (
    <article className="appointment-card">
      <div className="appointment-card-icon">
        <CalendarDays size={26} aria-hidden="true" />
      </div>
      <div className="appointment-card-body">
        <div className="appointment-card-heading">
          <span className="eyebrow">{item.code}</span>
          <span className="status-badge">{bookingStatusLabels[item.status]}</span>
        </div>
        <h2>
          {item.petName} · {item.serviceName}
        </h2>
        <p>
          <time dateTime={item.startsAt}>{appointmentDate(item.startsAt)}</time>
        </p>
        <p>
          {item.veterinarianName}
          {!item.petActive ? ' · Mascota desactivada' : ''}
        </p>
        {item.proposal ? (
          <p className="appointment-proposal-note">
            Nuevo horario propuesto: {appointmentDate(item.proposal.startsAt)}
          </p>
        ) : null}
        <Link
          className="text-link"
          to={`${staff ? '/veterinario' : '/propietario'}/citas/${item.id}`}
        >
          Ver detalle <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
export function SlotChoices({
  slots,
  value,
  onChange,
  error,
}: {
  slots: { hour: number }[];
  value: number | null;
  onChange: (hour: number) => void;
  error?: string;
}) {
  const errorId = useId();
  return (
    <fieldset className="appointment-slots">
      <legend>Horarios disponibles · hora de Managua</legend>
      <div>
        {slots.map((slot) => (
          <label key={slot.hour} className={value === slot.hour ? 'selected' : ''}>
            <input
              type="radio"
              name="hour"
              value={slot.hour}
              checked={value === slot.hour}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={() => onChange(slot.hour)}
            />
            <span>{hourLabel(slot.hour)}</span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
