import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { type Booking, type Consultation } from '@el-flaco/contracts';
import { clinicalService } from '../../services/clinical';
import { useResource } from '../owner/use-resource';
import { ResourceState } from '../owner/OwnerComponents';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { Dialog } from '../../components/ui/Dialog';
import { ClinicalContent } from './ClinicalPages';
import { ConsultationForm, ClinicalText } from './ConsultationForm';
import { appointmentDate } from '../appointments/format';

export function ClinicalAppointmentActions({
  item,
  changed,
}: {
  item: Booking;
  changed: () => void;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [reason, setReason] = useState('');
  const attempt = useRef({ body: '', key: '' });
  async function act(noShow = false) {
    const body = JSON.stringify({
      id: item.id,
      version: item.version,
      noShow,
      reason: noShow ? reason : '',
    });
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      if (noShow) {
        await clinicalService.noShow(item.id, item.version, reason, attempt.current.key);
        setDialog(false);
        changed();
      } else {
        const c = await clinicalService.start(item.id, item.version, attempt.current.key);
        navigate('/veterinario/consultas/' + c.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="clinical-note">
      <h2>Atención clínica</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Link className="text-link" to={'/veterinario/pacientes/' + item.petId}>
        Consultar expediente asignado
      </Link>
      {item.status === 'confirmed' ? (
        <>
          <p>
            Inicia la atención desde el horario confirmado. La ausencia se registra después de
            terminar el bloque.
          </p>
          <div className="clinical-actions">
            <Button disabled={busy} onClick={() => void act()}>
              Iniciar consulta
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setDialog(true)}>
              Registrar ausencia
            </Button>
          </div>
        </>
      ) : null}
      <Dialog
        open={dialog}
        title="Registrar ausencia"
        onClose={() => {
          if (!busy) setDialog(false);
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(true);
          }}
        >
          <ClinicalText
            label="Motivo de ausencia"
            required
            maxLength={1000}
            value={reason}
            onChange={setReason}
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" disabled={busy || reason.trim().length < 5}>
            Confirmar ausencia
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
export default function ConsultationPage() {
  const { id = '' } = useParams();
  const resource = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [item, catalog] = await Promise.all([
          clinicalService.get(id, signal),
          clinicalService.catalog(signal),
        ]);
        return { item, catalog };
      },
      [id],
    ),
  );
  const [message, setMessage] = useState('');
  return (
    <>
      <p className="eyebrow">Atención y documentos</p>
      <h1>Consulta veterinaria</h1>
      <div className="clinical-actions">
        <Link className="text-link" to="/veterinario/agenda">
          Volver a la agenda
        </Link>
        <Button variant="secondary" onClick={resource.reload}>
          Actualizar consulta
        </Button>
      </div>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <ResourceState {...resource}>
        {resource.data ? (
          <ConsultationWorkspace
            key={resource.data.item.id + ':' + resource.data.item.version}
            item={resource.data.item}
            catalog={resource.data.catalog}
            changed={() => {
              setMessage('Operación registrada. Los documentos requieren publicación explícita.');
              resource.reload();
            }}
          />
        ) : null}
      </ResourceState>
    </>
  );
}
function ConsultationWorkspace({
  item,
  catalog,
  changed,
}: {
  item: Consultation;
  catalog: Awaited<ReturnType<typeof clinicalService.catalog>>;
  changed: () => void;
}) {
  const [edit, setEdit] = useState(!item.completedAt);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef({ body: '', key: '' });
  async function action(action: string, body: unknown) {
    const serialized = JSON.stringify({ action, body });
    if (attempt.current.body !== serialized)
      attempt.current = { body: serialized, key: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      await clinicalService.change(item.id, action, body, attempt.current.key);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="clinical-note">
        <h2>
          {item.petName} · {item.code}
        </h2>
        <p>
          {item.veterinarianName} · Inicio {appointmentDate(item.startedAt)}
        </p>
        <p>
          {item.completedAt ? 'Finalizada ' + appointmentDate(item.completedAt) : 'En consulta'} ·
          Versión {item.version}
        </p>
        <Link
          className="text-link"
          to={'/veterinario/pacientes/' + item.petId}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ver expediente de la mascota (otra pestaña)
        </Link>
        {item.canEdit ? (
          <p>
            <Link
              className="text-link"
              to={'/veterinario/inventario/consumos?consultationId=' + item.id}
              target="_blank"
              rel="noopener noreferrer"
            >
              Registrar consumo de insumos (otra pestaña)
            </Link>
          </p>
        ) : null}
      </header>
      {item.canEdit && edit ? (
        <>
          <ConsultationForm item={item} catalog={catalog} changed={changed} />
          {item.completedAt ? (
            <Button variant="secondary" onClick={() => setEdit(false)}>
              Cerrar edición
            </Button>
          ) : null}
        </>
      ) : (
        <>
          <ClinicalContent content={item.content} />
          {item.content.internalNotes ? (
            <div className="clinical-note">
              <h3>Notas internas · privadas</h3>
              <p>{item.content.internalNotes}</p>
            </div>
          ) : null}
          {item.canEdit ? (
            <Button variant="secondary" onClick={() => setEdit(true)}>
              Corregir consulta con auditoría
            </Button>
          ) : null}
        </>
      )}
      {item.completedAt && item.canEdit && !edit ? (
        <section className="clinical-note">
          <h2>Publicación y farmacia</h2>
          <p>
            Cada publicación autoriza solo esa sección para el propietario. Las notas internas nunca
            se incluyen. Una corrección conserva la publicación anterior hasta publicar la nueva
            versión.
          </p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="clinical-actions">
            {(['history', 'prescriptions', 'vaccines', 'exams'] as const).map((section, i) => (
              <Button
                key={section}
                variant="secondary"
                disabled={busy}
                onClick={() => void action('publish', { version: item.version, section })}
              >
                Publicar {['resumen', 'receta', 'prevención', 'exámenes'][i]}
              </Button>
            ))}
            <Button
              variant="secondary"
              disabled={
                busy ||
                !item.content.prescription.length ||
                item.pharmacyRequests.some((p) => p.version === item.version)
              }
              onClick={() => void action('pharmacy', { version: item.version })}
            >
              Solicitar farmacia
            </Button>
          </div>
          <ul>
            {item.publications.map((p) => (
              <li key={p.section + ':' + p.version}>
                {
                  {
                    history: 'Resumen',
                    prescriptions: 'Receta',
                    vaccines: 'Prevención',
                    exams: 'Exámenes',
                  }[p.section]
                }{' '}
                · Versión {p.version} · {appointmentDate(p.publishedAt)}
              </li>
            ))}
          </ul>
          {item.pharmacyRequests.length ? (
            <p>
              {item.pharmacyRequests.length} solicitud(es) de farmacia registradas y pendientes.
              Despacho e inventario se habilitarán en fase 8.
            </p>
          ) : null}
        </section>
      ) : null}
      {item.completedAt ? (
        <section className="clinical-note">
          <h2>Exámenes y resultados posteriores</h2>
          {item.results.length ? (
            <ul className="clinical-list">
              {item.results.map((r) => (
                <li key={r.id}>
                  <h3>{r.type}</h3>
                  <p>
                    {r.performedOn} · {r.observations} · {r.publishedAt ? 'Publicado' : 'Privado'}
                  </p>
                  <a className="text-link" href={clinicalService.file('veterinarian', r.id)}>
                    Descargar {r.filename}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p>Sin resultados adjuntos.</p>
          )}
          {item.canEdit && item.examRequests.length ? (
            <ExamUpload item={item} changed={changed} />
          ) : null}
        </section>
      ) : null}
      <section className="clinical-note">
        <h2>Historial de cambios</h2>
        <ol>
          {item.revisions.map((r) => (
            <li key={r.version}>
              Versión {r.version} · {appointmentDate(r.createdAt)} · {r.reason}
              <details>
                <summary>Consultar contenido de la versión {r.version}</summary>
                <ClinicalContent content={r.content} />
                {r.content.internalNotes ? <p>Notas internas: {r.content.internalNotes}</p> : null}
              </details>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
function ExamUpload({ item, changed }: { item: Consultation; changed: () => void }) {
  const [examRequestId, setExam] = useState(item.examRequests[0]?.id ?? '');
  const [performedOn, setDate] = useState('');
  const [observations, setObservations] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef({ body: '', key: '' });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return;
    if (file.size > 5242880) {
      setError('El archivo debe ocupar hasta 5 MiB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.readAsDataURL(file);
      });
      const body = {
        version: item.version,
        examRequestId,
        performedOn,
        observations,
        filename: file.name,
        contentType: file.type,
        data,
      };
      const serialized = JSON.stringify(body);
      if (attempt.current.body !== serialized)
        attempt.current = { body: serialized, key: crypto.randomUUID() };
      await clinicalService.change(item.id, 'results', body, attempt.current.key);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo adjuntar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="clinical-form" onSubmit={(e) => void submit(e)}>
      <h3>Añadir resultado privado</h3>
      <p>
        PDF o imagen estática, hasta 5 MiB. El resultado se publica por separado y no reabre la
        consulta.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <SelectField
        label="Examen solicitado"
        required
        value={examRequestId}
        onChange={(e) => setExam(e.target.value)}
      >
        {item.examRequests.map((q) => (
          <option value={q.id} key={q.id}>
            {q.type}
          </option>
        ))}
      </SelectField>
      <FormField
        label="Fecha del resultado"
        type="date"
        required
        value={performedOn}
        onChange={(e) => setDate(e.target.value)}
      />
      <ClinicalText
        label="Observaciones del resultado"
        value={observations}
        onChange={setObservations}
      />
      <FormField
        label="Archivo del resultado"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        required
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <Button type="submit" disabled={busy}>
        {busy ? 'Adjuntando…' : 'Guardar resultado privado'}
      </Button>
    </form>
  );
}
