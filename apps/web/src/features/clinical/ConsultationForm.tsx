import { useId, useRef, useState, type FormEvent } from 'react';
import {
  consultationSaveSchema,
  consultationFinalizeSchema,
  consultationCorrectionSchema,
  type Consultation,
} from '@el-flaco/contracts';
import { clinicalService } from '../../services/clinical';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Feedback';
import { Dialog } from '../../components/ui/Dialog';

type Catalog = Awaited<ReturnType<typeof clinicalService.catalog>>;
export function ClinicalText({
  label,
  value,
  onChange,
  maxLength = 4000,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>
        {label}
        {required ? ' (obligatorio)' : ''}
      </label>
      <textarea
        id={id}
        required={required}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
      />
    </div>
  );
}
export function ConsultationForm({
  item,
  catalog,
  changed,
}: {
  item: Consultation;
  catalog: Catalog;
  changed: (item: Consultation) => void;
}) {
  const [content, setContent] = useState(item.content);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const attempt = useRef({ body: '', key: '' });
  const field = <K extends keyof typeof content>(name: K, value: (typeof content)[K]) =>
    setContent((c) => ({ ...c, [name]: value }));
  function validate(finalize: boolean) {
    const parsed = (
      item.completedAt
        ? consultationCorrectionSchema
        : finalize
          ? consultationFinalizeSchema
          : consultationSaveSchema
    ).safeParse({ version: item.version, content, ...(item.completedAt ? { reason } : {}) });
    if (parsed.success) return parsed.data;
    setError(parsed.error.issues.map((i) => i.path.join(' › ') + ': ' + i.message).join(' '));
    requestAnimationFrame(() => errorRef.current?.focus());
    return null;
  }
  async function save(finalize: boolean) {
    const input = validate(finalize);
    if (!input) return;
    const action = item.completedAt ? 'correct' : finalize ? 'finalize' : 'save';
    const body = JSON.stringify({ action, input });
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      changed(await clinicalService.change(item.id, action, input, attempt.current.key));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void save(false);
  }
  return (
    <form className="clinical-form" onSubmit={submit}>
      <div ref={errorRef} tabIndex={-1}>
        {error ? (
          <Notice tone="error">
            {error} Tus datos se conservan en este formulario. Si hay conflicto, copia los cambios
            antes de actualizar.
          </Notice>
        ) : null}
      </div>
      <fieldset disabled={busy}>
        <legend>1. Atención y evaluación</legend>
        <div className="clinical-grid">
          <SelectField
            label="Prioridad clínica validada"
            value={content.priority}
            onChange={(e) => field('priority', e.target.value as typeof content.priority)}
          >
            <option value="low">Baja</option>
            <option value="normal">Normal</option>
            <option value="high">Alta</option>
            <option value="emergency">Emergencia</option>
          </SelectField>
          <FormField
            label="Peso (kg)"
            type="number"
            step="any"
            min="0.001"
            max="10000"
            value={content.weightKg ?? ''}
            onChange={(e) => field('weightKg', e.target.value ? Number(e.target.value) : null)}
          />
          <FormField
            label="Temperatura (°C)"
            type="number"
            step="any"
            min="0"
            max="60"
            value={content.temperatureC ?? ''}
            onChange={(e) => field('temperatureC', e.target.value ? Number(e.target.value) : null)}
          />
        </div>
        <ClinicalText
          label="Motivo de consulta"
          required
          maxLength={2000}
          value={content.reason}
          onChange={(v) => field('reason', v)}
        />
        <ClinicalText
          label="Síntomas"
          value={content.symptoms}
          onChange={(v) => field('symptoms', v)}
        />
        <ClinicalText
          label="Observaciones clínicas"
          value={content.observations}
          onChange={(v) => field('observations', v)}
        />
        <ClinicalText
          label="Notas internas (privadas)"
          value={content.internalNotes}
          onChange={(v) => field('internalNotes', v)}
        />
      </fieldset>
      <fieldset disabled={busy}>
        <legend>2. Diagnósticos profesionales</legend>
        <p>
          Catálogo académico local para pruebas, sin equivalencia a una clasificación médica
          oficial. El profesional redacta el diagnóstico; el sistema no lo infiere.
        </p>
        {content.diagnoses.map((d, i) => (
          <div className="clinical-item" key={i}>
            <SelectField
              label={`Diagnóstico ${i + 1}`}
              value={d.catalogId}
              onChange={(e) =>
                field(
                  'diagnoses',
                  content.diagnoses.map((x, n) =>
                    n === i ? { ...x, catalogId: e.target.value } : x,
                  ),
                )
              }
            >
              {!catalog.diagnoses.some((x) => x.id === d.catalogId) ? (
                <option value={d.catalogId}>{d.name ?? 'Diagnóstico conservado'} · inactivo</option>
              ) : null}
              {catalog.diagnoses.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.code} · {x.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={`Certeza ${i + 1}`}
              value={d.certainty}
              onChange={(e) =>
                field(
                  'diagnoses',
                  content.diagnoses.map((x, n) =>
                    n === i ? { ...x, certainty: e.target.value as typeof d.certainty } : x,
                  ),
                )
              }
            >
              <option value="preliminary">Preliminar</option>
              <option value="definitive">Definitivo</option>
            </SelectField>
            <ClinicalText
              label={`Detalle diagnóstico ${i + 1}`}
              maxLength={2000}
              value={d.detail}
              onChange={(v) =>
                field(
                  'diagnoses',
                  content.diagnoses.map((x, n) => (n === i ? { ...x, detail: v } : x)),
                )
              }
            />
            <Button
              variant="secondary"
              onClick={() =>
                field(
                  'diagnoses',
                  content.diagnoses.filter((_, n) => n !== i),
                )
              }
            >
              Quitar diagnóstico {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={content.diagnoses.length >= 20 || !catalog.diagnoses.length}
          onClick={() =>
            field('diagnoses', [
              ...content.diagnoses,
              { catalogId: catalog.diagnoses[0]!.id, certainty: 'preliminary', detail: '' },
            ])
          }
        >
          Añadir diagnóstico
        </Button>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>3. Procedimientos y plan</legend>
        {content.procedures.map((p, i) => (
          <div className="clinical-item" key={i}>
            <SelectField
              label={`Procedimiento ${i + 1}`}
              value={p.serviceId}
              onChange={(e) =>
                field(
                  'procedures',
                  content.procedures.map((x, n) =>
                    n === i ? { ...x, serviceId: e.target.value } : x,
                  ),
                )
              }
            >
              {!catalog.services.some((x) => x.id === p.serviceId) ? (
                <option value={p.serviceId}>
                  {p.name ?? 'Procedimiento conservado'} · inactivo
                </option>
              ) : null}
              {catalog.services.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                  {x.demonstration ? ' · Demostración' : ''}
                </option>
              ))}
            </SelectField>
            <FormField
              label={`Cantidad del procedimiento ${i + 1}`}
              type="number"
              min="1"
              max="100"
              required
              value={p.quantity}
              onChange={(e) =>
                field(
                  'procedures',
                  content.procedures.map((x, n) =>
                    n === i ? { ...x, quantity: Number(e.target.value) } : x,
                  ),
                )
              }
            />
            <ClinicalText
              label={`Observaciones del procedimiento ${i + 1}`}
              maxLength={2000}
              value={p.observations}
              onChange={(v) =>
                field(
                  'procedures',
                  content.procedures.map((x, n) => (n === i ? { ...x, observations: v } : x)),
                )
              }
            />
            <Button
              variant="secondary"
              onClick={() =>
                field(
                  'procedures',
                  content.procedures.filter((_, n) => n !== i),
                )
              }
            >
              Quitar procedimiento {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={content.procedures.length >= 30 || !catalog.services.length}
          onClick={() =>
            field('procedures', [
              ...content.procedures,
              { serviceId: catalog.services[0]!.id, quantity: 1, observations: '' },
            ])
          }
        >
          Añadir procedimiento
        </Button>
        <ClinicalText
          label="Tratamiento"
          value={content.treatment}
          onChange={(v) => field('treatment', v)}
        />
        <ClinicalText
          label="Recomendaciones"
          value={content.recommendations}
          onChange={(v) => field('recommendations', v)}
        />
        <FormField
          label="Fecha de seguimiento"
          type="date"
          value={content.followUpOn ?? ''}
          onChange={(e) => field('followUpOn', e.target.value || null)}
        />
      </fieldset>
      <fieldset disabled={busy}>
        <legend>4. Receta</legend>
        <p>
          Prescribir y solicitar farmacia conserva la receta. La entrega, venta y consumo se
          gestionarán por separado.
        </p>
        {content.prescription.map((p, i) => (
          <div className="clinical-item" key={i}>
            <h3>Medicamento {i + 1}</h3>
            <div className="clinical-grid">
              {(['medication', 'dose', 'route', 'frequency', 'duration', 'unit'] as const).map(
                (name, n) => (
                  <FormField
                    key={name}
                    required
                    maxLength={name === 'route' ? 120 : name === 'unit' ? 80 : 200}
                    label={`${['Medicamento', 'Dosis', 'Vía', 'Frecuencia', 'Duración', 'Unidad'][n]} ${i + 1}`}
                    value={p[name]}
                    onChange={(e) =>
                      field(
                        'prescription',
                        content.prescription.map((x, j) =>
                          j === i ? { ...x, [name]: e.target.value } : x,
                        ),
                      )
                    }
                  />
                ),
              )}
              <FormField
                required
                label={`Cantidad recetada ${i + 1}`}
                type="number"
                step="any"
                min="0.001"
                max="1000000"
                value={p.quantity}
                onChange={(e) =>
                  field(
                    'prescription',
                    content.prescription.map((x, n) =>
                      n === i ? { ...x, quantity: Number(e.target.value) } : x,
                    ),
                  )
                }
              />
            </div>
            <ClinicalText
              required
              label={`Indicaciones ${i + 1}`}
              maxLength={2000}
              value={p.instructions}
              onChange={(v) =>
                field(
                  'prescription',
                  content.prescription.map((x, n) => (n === i ? { ...x, instructions: v } : x)),
                )
              }
            />
            <Button
              variant="secondary"
              onClick={() =>
                field(
                  'prescription',
                  content.prescription.filter((_, n) => n !== i),
                )
              }
            >
              Quitar medicamento {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={content.prescription.length >= 30}
          onClick={() =>
            field('prescription', [
              ...content.prescription,
              {
                medication: '',
                dose: '',
                route: '',
                frequency: '',
                duration: '',
                quantity: 1,
                unit: '',
                instructions: '',
              },
            ])
          }
        >
          Añadir medicamento
        </Button>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>5. Prevención</legend>
        {content.prevention.map((p, i) => (
          <div className="clinical-item" key={i}>
            <SelectField
              label={`Tipo de prevención ${i + 1}`}
              value={p.kind}
              onChange={(e) =>
                field(
                  'prevention',
                  content.prevention.map((x, n) =>
                    n === i ? { ...x, kind: e.target.value as typeof p.kind } : x,
                  ),
                )
              }
            >
              <option value="vaccine">Vacuna</option>
              <option value="deworming">Desparasitación</option>
            </SelectField>
            <div className="clinical-grid">
              <FormField
                required
                label={`Nombre de aplicación ${i + 1}`}
                maxLength={200}
                value={p.name}
                onChange={(e) =>
                  field(
                    'prevention',
                    content.prevention.map((x, n) =>
                      n === i ? { ...x, name: e.target.value } : x,
                    ),
                  )
                }
              />
              <FormField
                required
                label={`Lote ${i + 1}`}
                maxLength={120}
                value={p.lot}
                onChange={(e) =>
                  field(
                    'prevention',
                    content.prevention.map((x, n) => (n === i ? { ...x, lot: e.target.value } : x)),
                  )
                }
              />
              <FormField
                required
                label={`Fecha de aplicación ${i + 1}`}
                type="date"
                value={p.appliedOn}
                onChange={(e) =>
                  field(
                    'prevention',
                    content.prevention.map((x, n) =>
                      n === i ? { ...x, appliedOn: e.target.value } : x,
                    ),
                  )
                }
              />
              <FormField
                label={`Próxima dosis ${i + 1}`}
                type="date"
                value={p.nextDoseOn ?? ''}
                onChange={(e) =>
                  field(
                    'prevention',
                    content.prevention.map((x, n) =>
                      n === i ? { ...x, nextDoseOn: e.target.value || null } : x,
                    ),
                  )
                }
              />
            </div>
            <ClinicalText
              label={`Observaciones preventivas ${i + 1}`}
              maxLength={2000}
              value={p.observations}
              onChange={(v) =>
                field(
                  'prevention',
                  content.prevention.map((x, n) => (n === i ? { ...x, observations: v } : x)),
                )
              }
            />
            <Button
              variant="secondary"
              onClick={() =>
                field(
                  'prevention',
                  content.prevention.filter((_, n) => n !== i),
                )
              }
            >
              Quitar aplicación {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={content.prevention.length >= 30}
          onClick={() =>
            field('prevention', [
              ...content.prevention,
              {
                kind: 'vaccine',
                name: '',
                lot: '',
                appliedOn: '',
                nextDoseOn: null,
                observations: '',
              },
            ])
          }
        >
          Añadir aplicación
        </Button>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>6. Exámenes solicitados</legend>
        {content.examRequests.map((p, i) => (
          <div className="clinical-item" key={i}>
            <FormField
              required
              disabled={!!item.completedAt && i < item.content.examRequests.length}
              label={`Tipo de examen ${i + 1}`}
              maxLength={200}
              value={p.type}
              onChange={(e) =>
                field(
                  'examRequests',
                  content.examRequests.map((x, n) =>
                    n === i ? { ...x, type: e.target.value } : x,
                  ),
                )
              }
            />
            {item.completedAt && i < item.content.examRequests.length ? (
              <p>{p.observations}</p>
            ) : (
              <ClinicalText
                label={`Observaciones del examen ${i + 1}`}
                maxLength={2000}
                value={p.observations}
                onChange={(v) =>
                  field(
                    'examRequests',
                    content.examRequests.map((x, n) => (n === i ? { ...x, observations: v } : x)),
                  )
                }
              />
            )}
            <Button
              variant="secondary"
              disabled={!!item.completedAt && i < item.content.examRequests.length}
              onClick={() =>
                field(
                  'examRequests',
                  content.examRequests.filter((_, n) => n !== i),
                )
              }
            >
              Quitar examen {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          disabled={content.examRequests.length >= 30}
          onClick={() =>
            field('examRequests', [...content.examRequests, { type: '', observations: '' }])
          }
        >
          Añadir examen
        </Button>
      </fieldset>
      {item.completedAt ? (
        <ClinicalText
          label="Motivo de la corrección"
          required
          maxLength={2000}
          value={reason}
          onChange={setReason}
        />
      ) : null}
      <div className="clinical-actions">
        <Button type="submit" disabled={busy}>
          {busy
            ? 'Guardando…'
            : item.completedAt
              ? 'Guardar corrección auditada'
              : 'Guardar borrador'}
        </Button>
        {!item.completedAt ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (validate(true)) setConfirm(true);
            }}
          >
            Finalizar consulta
          </Button>
        ) : null}
      </div>
      <Dialog
        open={confirm}
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
        title="Finalizar esta consulta"
      >
        <p>
          La atención quedará finalizada con tu identidad y fecha. Los documentos permanecerán
          privados hasta publicarlos expresamente. Los cambios posteriores requerirán una corrección
          con motivo.
        </p>
        <Button disabled={busy} onClick={() => void save(true)}>
          Confirmar finalización
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>
          Volver al borrador
        </Button>
      </Dialog>
    </form>
  );
}
