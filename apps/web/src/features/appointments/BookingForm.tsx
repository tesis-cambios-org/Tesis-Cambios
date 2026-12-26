import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { bookingInputSchema, bookingUrgencyLabels, type BookingInput } from '@el-flaco/contracts';
import { appointmentService } from '../../services/appointments';
import { ownerService } from '../../services/owner';
import { AuthError } from '../../services/auth';
import { PageBanner } from '../../components/PageBanner';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState, Notice, LoadingState } from '../../components/ui/Feedback';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { useResource } from '../owner/use-resource';
import { SlotChoices } from './AppointmentComponents';
import { hourLabel, localDateToday } from './format';
import '../../styles/appointments.css';

export default function BookingForm() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const catalog = useResource(
    useCallback((signal: AbortSignal) => appointmentService.catalog(signal), []),
  );
  const [petPage, setPetPage] = useState(1);
  const pets = useResource(
    useCallback(
      (signal: AbortSignal) => ownerService.pets(`status=active&page=${petPage}`, signal),
      [petPage],
    ),
  );
  const [petId, setPet] = useState('');
  const [serviceId, setService] = useState<string | null>(null);
  const [veterinarianId, setVet] = useState('');
  const [date, setDate] = useState('');
  const [hour, setHour] = useState<number | null>(null);
  const [urgency, setUrgency] = useState('normal');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<BookingInput | null>(null);
  const attempt = useRef<{ serialized: string; key: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const defaultService =
    catalog.data?.services.find((item) => item.slug === params.get('servicio'))?.id ?? '';
  const chosenService = serviceId ?? defaultService;
  const available = useResource(
    useCallback(
      (signal: AbortSignal) => {
        if (!petId || !chosenService || !veterinarianId || !date) return Promise.resolve(null);
        return appointmentService.availability(
          new URLSearchParams({ petId, serviceId: chosenService, veterinarianId, date }).toString(),
          signal,
        );
      },
      [petId, chosenService, veterinarianId, date],
    ),
  );
  const veterinarians =
    catalog.data?.veterinarians.filter((vet) => vet.serviceIds.includes(chosenService)) ?? [];
  const clearHour = () => {
    setHour(null);
    setReview(null);
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const fields = new FormData(event.currentTarget);
    const parsed = bookingInputSchema.safeParse({
      petId,
      serviceId: chosenService,
      veterinarianId,
      date,
      hour: hour ?? -1,
      reason: fields.get('reason'),
      observations: fields.get('observations'),
      urgency,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        fieldErrors[field] = [issue.message];
      }
      setErrors(fieldErrors);
      setError('Revisa los campos indicados antes de continuar.');
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (
      available.loading ||
      !available.data?.slots.some((slot) => slot.hour === parsed.data.hour)
    ) {
      setError('Selecciona un horario de la disponibilidad actual.');
      return;
    }
    setErrors({});
    setReview(parsed.data);
  }
  async function confirm() {
    if (!review) return;
    setBusy(true);
    setError('');
    const serialized = JSON.stringify(review);
    if (attempt.current?.serialized !== serialized)
      attempt.current = { serialized, key: crypto.randomUUID() };
    try {
      const result = await appointmentService.create(review, attempt.current!.key);
      navigate('/propietario/citas/' + result.id, { replace: true });
    } catch (error) {
      setReview(null);
      setError(error instanceof Error ? error.message : 'No se pudo solicitar la cita.');
      if (error instanceof AuthError && error.code === 'SLOT_UNAVAILABLE') {
        setHour(null);
        available.reload();
      }
      if (error instanceof AuthError && error.fields) setErrors(error.fields);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageBanner
        title="Solicitar una cita"
        description="Elige a quién acompañamos, el servicio y un horario disponible."
        variant="compact"
      />
      <section className="container section appointment-booking">
        <Link className="text-link" to="/propietario/citas">
          Volver a mis citas
        </Link>
        <ResourceState {...catalog}>
          {catalog.data && !catalog.data.veterinarians.length ? (
            <EmptyState
              title="Aún no hay veterinarios habilitados para recibir solicitudes"
              action={
                <ButtonLink to="/propietario/mascotas" variant="secondary">
                  Ver mis mascotas
                </ButtonLink>
              }
            >
              La agenda de pruebas necesita personal autorizado y servicios asignados. Los perfiles
              públicos son demostrativos y no crean cuentas de personal. No se ha enviado ninguna
              solicitud.
            </EmptyState>
          ) : (
            <>
              <Notice>
                Agenda de pruebas · lunes a viernes, 08:00–17:00; descanso 12:00–13:00. Bloques de
                una hora. Catálogo demostrativo, sin tarifas confirmadas. Una reserva no garantiza
                atención inmediata.
              </Notice>
              <form className="appointment-form" ref={form} onSubmit={submit} noValidate>
                {error ? (
                  <div tabIndex={-1}>
                    <Notice tone="error">{error}</Notice>
                  </div>
                ) : null}
                <fieldset>
                  <legend>
                    <span>01</span> Mascota y atención
                  </legend>
                  <ResourceState {...pets}>
                    {pets.data?.items.length ? (
                      <>
                        <SelectField
                          label="Mascota"
                          name="petId"
                          required
                          value={petId}
                          error={errors.petId?.[0]}
                          onChange={(event) => {
                            setPet(event.target.value);
                            clearHour();
                          }}
                        >
                          <option value="">Selecciona una mascota</option>
                          {pets.data.items.map((pet) => (
                            <option key={pet.id} value={pet.id}>
                              {pet.name}
                            </option>
                          ))}
                        </SelectField>
                        <Pagination
                          {...pets.data}
                          onPage={(page) => {
                            setPet('');
                            setPetPage(page);
                            clearHour();
                          }}
                        />
                      </>
                    ) : (
                      <EmptyState
                        title="Registra una mascota para continuar"
                        action={
                          <ButtonLink to="/propietario/mascotas/nueva">
                            Registrar mascota
                          </ButtonLink>
                        }
                      >
                        Solo las mascotas activas pueden solicitar un horario nuevo.
                      </EmptyState>
                    )}
                  </ResourceState>
                  <div className="appointment-fields">
                    <SelectField
                      label="Servicio"
                      name="serviceId"
                      required
                      value={chosenService}
                      error={errors.serviceId?.[0]}
                      onChange={(event) => {
                        setService(event.target.value);
                        setVet('');
                        clearHour();
                      }}
                    >
                      <option value="">Selecciona un servicio</option>
                      {catalog.data?.services.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name}
                        </option>
                      ))}
                    </SelectField>
                    <SelectField
                      label="Veterinario"
                      name="veterinarianId"
                      required
                      value={veterinarianId}
                      error={errors.veterinarianId?.[0]}
                      disabled={!chosenService}
                      onChange={(event) => {
                        setVet(event.target.value);
                        clearHour();
                      }}
                    >
                      <option value="">Selecciona un veterinario</option>
                      {veterinarians.map((vet) => (
                        <option key={vet.id} value={vet.id}>
                          {vet.name}
                          {vet.demonstration ? ' · Pruebas' : ''}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  {chosenService && !veterinarians.length ? (
                    <p>No hay veterinarios habilitados para este servicio.</p>
                  ) : null}
                </fieldset>
                <fieldset>
                  <legend>
                    <span>02</span> Fecha y horario
                  </legend>
                  <FormField
                    label="Fecha de la cita"
                    name="date"
                    type="date"
                    min={localDateToday()}
                    required
                    value={date}
                    error={errors.date?.[0]}
                    onChange={(event) => {
                      setDate(event.target.value);
                      clearHour();
                    }}
                    hint={`Se muestran horarios de los próximos ${catalog.data?.policy.horizonDays ?? 90} días, en hora de Managua.`}
                  />
                  {available.loading ? (
                    <LoadingState>Consultando disponibilidad…</LoadingState>
                  ) : available.error ? (
                    <>
                      <Notice tone="error">{available.error}</Notice>
                      <Button variant="secondary" onClick={available.reload}>
                        Actualizar disponibilidad
                      </Button>
                    </>
                  ) : available.data?.slots.length ? (
                    <SlotChoices
                      slots={available.data.slots}
                      value={hour}
                      onChange={setHour}
                      error={errors.hour ? 'Selecciona un horario disponible.' : undefined}
                    />
                  ) : available.data ? (
                    <Notice>
                      No hay horarios disponibles para esta fecha. Prueba otro día o veterinario.
                    </Notice>
                  ) : (
                    <p>
                      Selecciona mascota, servicio, veterinario y fecha para consultar los horarios.
                    </p>
                  )}
                  {errors.hour && !available.data?.slots.length ? (
                    <p className="field-error" role="alert">
                      Selecciona un horario disponible.
                    </p>
                  ) : null}
                  {available.data ? (
                    <Button
                      variant="quiet"
                      onClick={() => {
                        setHour(null);
                        available.reload();
                      }}
                    >
                      Actualizar horarios
                    </Button>
                  ) : null}
                </fieldset>
                <fieldset>
                  <legend>
                    <span>03</span> Cuéntanos el motivo
                  </legend>
                  <div className="form-field">
                    <label htmlFor="booking-reason">Motivo (obligatorio)</label>
                    <textarea
                      id="booking-reason"
                      name="reason"
                      required
                      minLength={5}
                      maxLength={1000}
                      rows={3}
                      aria-invalid={!!errors.reason}
                      aria-describedby={errors.reason ? 'booking-reason-error' : undefined}
                    />
                    {errors.reason ? (
                      <p className="field-error" id="booking-reason-error">
                        {errors.reason[0]}
                      </p>
                    ) : null}
                  </div>
                  <div className="form-field">
                    <label htmlFor="booking-observations">Síntomas u observaciones</label>
                    <textarea
                      id="booking-observations"
                      name="observations"
                      maxLength={2000}
                      rows={3}
                    />
                  </div>
                  <SelectField
                    label="Urgencia percibida"
                    name="urgency"
                    required
                    value={urgency}
                    onChange={(event) => setUrgency(event.target.value)}
                  >
                    {Object.entries(bookingUrgencyLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </SelectField>
                  {urgency === 'emergency' ? (
                    <Notice tone="error">
                      La agenda no atiende emergencias ni garantiza respuesta inmediata. Contacta
                      directamente a una clínica veterinaria. El teléfono de El Flaco está pendiente
                      de confirmar; consulta <Link to="/contacto">Contacto</Link>.
                    </Notice>
                  ) : (
                    <p>
                      La prioridad clínica la determina el veterinario. Este formulario no realiza
                      diagnósticos.
                    </p>
                  )}
                </fieldset>
                <div className="appointment-submit">
                  <p>
                    El horario se reserva hasta {catalog.data?.policy.pendingHours ?? 24} horas o
                    hasta el inicio de la cita, lo que ocurra primero. Necesita confirmación
                    veterinaria.
                  </p>
                  <Button type="submit" disabled={busy || !pets.data?.items.length}>
                    Revisar solicitud
                  </Button>
                </div>
              </form>
            </>
          )}
        </ResourceState>
        <Dialog
          open={!!review}
          onClose={() => {
            if (!busy) setReview(null);
          }}
          title="Revisa tu solicitud"
        >
          {review ? (
            <>
              <dl className="appointment-data">
                <div>
                  <dt>Mascota</dt>
                  <dd>{pets.data?.items.find((pet) => pet.id === review.petId)?.name}</dd>
                </div>
                <div>
                  <dt>Servicio</dt>
                  <dd>
                    {
                      catalog.data?.services.find((service) => service.id === review.serviceId)
                        ?.name
                    }
                  </dd>
                </div>
                <div>
                  <dt>Veterinario</dt>
                  <dd>
                    {
                      catalog.data?.veterinarians.find((vet) => vet.id === review.veterinarianId)
                        ?.name
                    }
                  </dd>
                </div>
                <div>
                  <dt>Horario · Managua</dt>
                  <dd>
                    {review.date} · {hourLabel(review.hour)}
                  </dd>
                </div>
                <div>
                  <dt>Motivo</dt>
                  <dd>{review.reason}</dd>
                </div>
              </dl>
              <p>Enviar crea una solicitud pendiente de confirmación. No implica un pago.</p>
              <div className="owner-form-actions">
                <Button disabled={busy} onClick={() => void confirm()}>
                  {busy ? 'Enviando…' : 'Enviar solicitud'}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setReview(null)}>
                  Volver a editar
                </Button>
              </div>
            </>
          ) : null}
        </Dialog>
      </section>
    </>
  );
}
