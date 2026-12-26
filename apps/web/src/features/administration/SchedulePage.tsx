import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { adminScheduleInputSchema, type AdminSchedule } from '@el-flaco/contracts';
import { adminService } from '../../services/administration';
import { useResource } from '../owner/use-resource';
import { ResourceState } from '../owner/OwnerComponents';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { AdminForm, CatalogChecks, ReasonField } from './AdminComponents';
import { formText } from './admin-model';
const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const time = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const minute = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const localInput = (value: string) =>
  new Date(Date.parse(value) - 6 * 3600000).toISOString().slice(0, 16);
function ScheduleEditor({
  item,
  close,
  saved,
}: {
  item: AdminSchedule;
  close: () => void;
  saved: () => void;
}) {
  const [draft, setDraft] = useState(item);
  return (
    <AdminForm
      title="Editar horario y asignaciones"
      close={close}
      save={async (f, key) => {
        const { veterinarianId, veterinarianName, veterinarianEmail, ...value } = draft;
        void veterinarianName;
        void veterinarianEmail;
        await adminService.saveSchedule(
          veterinarianId,
          adminScheduleInputSchema.parse({ ...value, reason: formText(f, 'reason') }),
          key,
        );
        saved();
      }}
    >
      <input type="hidden" name="schedule" value={JSON.stringify(draft)} />
      <p>
        Zona America/Managua · jornada 08:00–17:00 · bloques de una hora. Cambios incompatibles con
        citas, propuestas o consultas vigentes serán rechazados.
      </p>
      <label className="admin-toggle">
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
        />
        Agenda habilitada
      </label>
      <label className="admin-toggle">
        <input
          type="checkbox"
          checked={draft.demonstration}
          onChange={(e) => setDraft({ ...draft, demonstration: e.target.checked })}
        />
        Configuración de demostración
      </label>
      <fieldset className="admin-checks">
        <legend>Días de atención</legend>
        {days.map((day, i) => (
          <label key={day}>
            <input
              type="checkbox"
              checked={draft.workingDays.includes(i)}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  workingDays: e.target.checked
                    ? [...draft.workingDays, i]
                    : draft.workingDays.filter((d) => d !== i),
                })
              }
            />
            {day}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Descansos</legend>
        {draft.breaks.map((b, i) => (
          <div className="admin-repeat" key={i}>
            <FormField
              label={`Inicio del descanso ${i + 1}`}
              type="time"
              min="08:00"
              max="16:59"
              required
              value={time(b.fromMinute)}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  breaks: draft.breaks.map((x, n) =>
                    n === i ? { ...x, fromMinute: minute(e.target.value) } : x,
                  ),
                })
              }
            />
            <FormField
              label={`Fin del descanso ${i + 1}`}
              type="time"
              min="08:01"
              max="17:00"
              required
              value={time(b.toMinute)}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  breaks: draft.breaks.map((x, n) =>
                    n === i ? { ...x, toMinute: minute(e.target.value) } : x,
                  ),
                })
              }
            />
            <Button
              variant="quiet"
              onClick={() => setDraft({ ...draft, breaks: draft.breaks.filter((_, n) => n !== i) })}
            >
              Quitar descanso {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={draft.breaks.length >= 8}
          onClick={() =>
            setDraft({ ...draft, breaks: [...draft.breaks, { fromMinute: 720, toMinute: 780 }] })
          }
        >
          Añadir descanso
        </Button>
      </fieldset>
      <CatalogChecks
        kind="services"
        label="Servicios habilitados"
        selected={draft.serviceIds}
        change={(serviceIds) => setDraft({ ...draft, serviceIds })}
      />
      <CatalogChecks
        kind="specialties"
        label="Especialidades"
        selected={draft.specialtyIds}
        change={(specialtyIds) => setDraft({ ...draft, specialtyIds })}
      />
      <fieldset>
        <legend>Ausencias</legend>
        {draft.absences.map((a, i) => (
          <div className="admin-repeat" key={a.id}>
            <FormField
              label={`Inicio de ausencia ${i + 1}`}
              type="datetime-local"
              value={localInput(a.startsAt)}
              required
              onChange={(e) => {
                if (e.target.value)
                  setDraft({
                    ...draft,
                    absences: draft.absences.map((x, n) =>
                      n === i ? { ...x, startsAt: e.target.value + ':00-06:00' } : x,
                    ),
                  });
              }}
            />
            <FormField
              label={`Fin de ausencia ${i + 1}`}
              type="datetime-local"
              value={localInput(a.endsAt)}
              required
              onChange={(e) => {
                if (e.target.value)
                  setDraft({
                    ...draft,
                    absences: draft.absences.map((x, n) =>
                      n === i ? { ...x, endsAt: e.target.value + ':00-06:00' } : x,
                    ),
                  });
              }}
            />
            <FormField
              label={`Motivo de ausencia ${i + 1}`}
              value={a.reason}
              required
              maxLength={500}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  absences: draft.absences.map((x, n) =>
                    n === i ? { ...x, reason: e.target.value } : x,
                  ),
                })
              }
            />
            <Button
              variant="quiet"
              onClick={() =>
                setDraft({ ...draft, absences: draft.absences.filter((_, n) => n !== i) })
              }
            >
              Quitar ausencia {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={draft.absences.length >= 100}
          onClick={() => {
            const start = new Date();
            start.setUTCMinutes(0, 0, 0);
            setDraft({
              ...draft,
              absences: [
                ...draft.absences,
                {
                  id: crypto.randomUUID(),
                  startsAt: start.toISOString(),
                  endsAt: new Date(start.getTime() + 3600000).toISOString(),
                  reason: '',
                },
              ],
            });
          }}
        >
          Añadir ausencia
        </Button>
      </fieldset>
      <ReasonField />
    </AdminForm>
  );
}
export default function SchedulePage() {
  const { id = '' } = useParams(),
    [edit, setEdit] = useState(false),
    [message, setMessage] = useState('');
  const r = useResource(
    useCallback((signal: AbortSignal) => adminService.schedule(id, signal), [id]),
  );
  return (
    <>
      <Link to="/administracion/personal">Volver a personal</Link>
      <p className="eyebrow">Disponibilidad profesional</p>
      <h1>Horario y asignaciones</h1>
      <p>
        Una sucursal · America/Managua. La configuración de pruebas no confirma horarios
        institucionales.
      </p>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <ResourceState {...r}>
        {r.data ? (
          <>
            <section className="admin-panel">
              <p>
                <strong>{r.data.veterinarianName}</strong>
                <br />
                {r.data.veterinarianEmail}
              </p>
              <h2>{r.data.enabled ? 'Agenda habilitada' : 'Agenda deshabilitada'}</h2>
              <p>
                {r.data.demonstration
                  ? 'Configuración de demostración.'
                  : 'Configuración operativa.'}
              </p>
              <dl className="admin-details">
                <div>
                  <dt>Días</dt>
                  <dd>
                    {r.data.workingDays.map((d) => days[d]).join(', ') || 'Sin días habilitados'}
                  </dd>
                </div>
                <div>
                  <dt>Descansos</dt>
                  <dd>
                    {r.data.breaks
                      .map((b) => `${time(b.fromMinute)}–${time(b.toMinute)}`)
                      .join(', ') || 'Sin descansos'}
                  </dd>
                </div>
                <div>
                  <dt>Asignaciones</dt>
                  <dd>
                    {r.data.serviceIds.length} servicios · {r.data.specialtyIds.length}{' '}
                    especialidades
                  </dd>
                </div>
                <div>
                  <dt>Ausencias registradas</dt>
                  <dd>{r.data.absences.length}</dd>
                </div>
              </dl>
              <Button onClick={() => setEdit(true)}>Editar horario y asignaciones</Button>
            </section>
            {edit ? (
              <ScheduleEditor
                item={r.data}
                close={() => setEdit(false)}
                saved={() => {
                  setMessage('Horario y asignaciones actualizados.');
                  r.reload();
                }}
              />
            ) : null}
          </>
        ) : null}
      </ResourceState>
    </>
  );
}
