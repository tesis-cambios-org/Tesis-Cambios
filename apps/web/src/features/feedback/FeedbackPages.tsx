import { useCallback, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  feedbackCreateSchema,
  feedbackActionSchema,
  type FeedbackRecord,
} from '@el-flaco/contracts';
import { feedbackService, type FeedbackRole } from '../../services/feedback';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import { PageBanner } from '../../components/PageBanner';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField, TextareaField } from '../../components/ui/FormField';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { AdminForm } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import '../../styles/administration.css';
import '../../styles/feedback.css';
const feedbackStatusLabels: Record<string, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  hidden: 'Oculta',
  in_review: 'En revisión',
  resolved: 'Resuelta',
};
const home = (role: FeedbackRole) =>
  role === 'owner' ? '/propietario/opiniones' : '/administracion/opiniones';
export function FeedbackListPage({ role }: { role: FeedbackRole }) {
  const [params, setParams] = useSearchParams(),
    [creating, setCreating] = useState(false);
  const kind = params.get('kind') === 'complaint' ? 'complaint' : 'review';
  const page = Math.max(1, Number(params.get('page')) || 1),
    status = params.get('status') ?? '';
  const query = new URLSearchParams({
    kind,
    page: String(page),
    ...(status ? { status } : {}),
  }).toString();
  const resource = useResource(
    useCallback((signal: AbortSignal) => feedbackService.list(role, query, signal), [role, query]),
  );
  const title = role === 'owner' ? 'Mis valoraciones y quejas' : 'Valoraciones y quejas';
  return (
    <>
      {role === 'owner' ? (
        <PageBanner
          title={title}
          description="Tu opinión y tus solicitudes, con seguimiento privado."
          variant="compact"
        />
      ) : (
        <>
          <p className="eyebrow">Escucha y seguimiento</p>
          <h1>{title}</h1>
        </>
      )}
      <section className={role === 'owner' ? 'container section feedback-page' : 'feedback-page'}>
        <div className="admin-actions">
          <Button
            variant={kind === 'review' ? 'primary' : 'secondary'}
            onClick={() => setParams({ kind: 'review' })}
          >
            Valoraciones
          </Button>
          <Button
            variant={kind === 'complaint' ? 'primary' : 'secondary'}
            onClick={() => setParams({ kind: 'complaint' })}
          >
            Quejas privadas
          </Button>
          {role === 'owner' ? (
            <Button onClick={() => setCreating(true)}>
              {kind === 'review' ? 'Valorar una consulta' : 'Presentar queja'}
            </Button>
          ) : (
            <Link to="/administracion">Administración</Link>
          )}
        </div>
        <p>
          {kind === 'review'
            ? 'Una valoración por consulta completada. Solo se publica tras aprobación: nombre de pila, médico, puntuación y comentario. Evita datos personales o clínicos en el comentario.'
            : 'Las quejas y sus respuestas solo son visibles para ti y administración. No se publican ni se comparten automáticamente con el médico señalado.'}
        </p>
        <form
          className="admin-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({
              kind,
              ...(formText(new FormData(e.currentTarget), 'status')
                ? { status: formText(new FormData(e.currentTarget), 'status') }
                : {}),
            });
          }}
        >
          <SelectField key={kind + status} label="Estado" name="status" defaultValue={status}>
            <option value="">Todos</option>
            {(kind === 'review'
              ? ['pending', 'approved', 'hidden']
              : ['pending', 'in_review', 'resolved']
            ).map((s) => (
              <option key={s} value={s}>
                {feedbackStatusLabels[s]}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
        </form>
        <ResourceState {...resource}>
          {resource.data?.items.length ? (
            <div className="feedback-list">
              {resource.data.items.map((r) => (
                <article className="feedback-card" key={r.id}>
                  <span className="status-badge">{feedbackStatusLabels[r.status]}</span>
                  <h2>
                    <Link to={home(role) + '/' + r.id}>{r.title}</Link>
                  </h2>
                  <p>
                    {r.appointmentCode ?? 'Sin atención vinculada'} ·{' '}
                    {r.veterinarianName ?? 'Atención administrativa'}
                  </p>
                  {r.score !== null ? <p>{r.score} de 5 estrellas</p> : null}
                  <p className="feedback-excerpt">{r.body || 'Sin comentario'}</p>
                  <time dateTime={r.createdAt}>
                    {new Date(r.createdAt).toLocaleString('es-NI', { timeZone: 'America/Managua' })}
                  </time>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState title={kind === 'review' ? 'Sin valoraciones' : 'Sin quejas'}>
              No hay registros en esta vista.
            </EmptyState>
          )}
          {resource.data ? (
            <Pagination
              {...resource.data}
              onPage={(next) => {
                const q = new URLSearchParams(params);
                q.set('page', String(next));
                setParams(q);
              }}
            />
          ) : null}
        </ResourceState>
      </section>
      {creating ? (
        <AdminForm
          title={kind === 'review' ? 'Valorar una consulta' : 'Presentar queja'}
          close={() => setCreating(false)}
          submitLabel="Enviar"
          save={async (f, key) => {
            const input =
              kind === 'review'
                ? {
                    kind,
                    appointmentCode: formText(f, 'appointmentCode'),
                    score: Number(formText(f, 'score')),
                    body: formText(f, 'body'),
                  }
                : {
                    kind,
                    appointmentCode: formText(f, 'appointmentCode') || null,
                    title: formText(f, 'title'),
                    body: formText(f, 'body'),
                  };
            await feedbackService.create(feedbackCreateSchema.parse(input), key);
            resource.reload();
          }}
        >
          <FormField
            label="Código de atención"
            name="appointmentCode"
            maxLength={80}
            required={kind === 'review'}
            defaultValue={params.get('cita') ?? ''}
            hint={
              kind === 'review'
                ? 'Copia el código de una de tus citas con consulta completada. El servidor comprobará que te pertenece.'
                : 'Opcional. Si indicas una de tus citas, se vinculará su médico; no recibirá acceso automático.'
            }
          />
          {kind === 'review' ? (
            <SelectField label="Puntuación" name="score" required defaultValue="">
              <option value="" disabled>
                Selecciona una puntuación
              </option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} de 5
                </option>
              ))}
            </SelectField>
          ) : (
            <FormField label="Asunto" name="title" required minLength={5} maxLength={160} />
          )}
          <TextareaField
            label={kind === 'review' ? 'Comentario' : 'Descripción de la queja'}
            name="body"
            rows={5}
            required={kind === 'complaint'}
            minLength={kind === 'complaint' ? 10 : undefined}
            maxLength={kind === 'review' ? 2000 : 4000}
            hint={
              kind === 'review'
                ? 'Opcional. Podrá publicarse tras moderación; evita datos sensibles.'
                : 'La descripción quedará conservada junto a las respuestas.'
            }
          />
        </AdminForm>
      ) : null}
    </>
  );
}
export function FeedbackDetailPage({ role }: { role: FeedbackRole }) {
  const { id = '' } = useParams(),
    [params, setParams] = useSearchParams(),
    [acting, setActing] = useState(false);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const resource = useResource(
    useCallback((signal: AbortSignal) => feedbackService.detail(role, id, signal), [role, id]),
  );
  const events = useResource(
    useCallback(
      (signal: AbortSignal) => feedbackService.events(role, id, page, signal),
      [role, id, page],
    ),
  );
  const r = resource.data;
  return (
    <>
      {role === 'owner' ? (
        <PageBanner
          title="Seguimiento de solicitud"
          description="Consulta tus respuestas y el historial de tu valoración o queja."
          variant="compact"
        />
      ) : null}
      <div className={role === 'owner' ? 'container section feedback-page' : 'feedback-page'}>
        <Link to={home(role) + (r ? '?kind=' + r.kind : '')}>Volver a valoraciones y quejas</Link>
        {role === 'administrator' ? <h1>Seguimiento de solicitud</h1> : null}
        <ResourceState {...resource}>
          {r ? (
            <article className="feedback-card">
              <span className="status-badge">{feedbackStatusLabels[r.status]}</span>
              <h2>{r.title}</h2>
              <p>
                {r.appointmentCode ?? 'Sin atención vinculada'} ·{' '}
                {r.veterinarianName ?? 'Atención administrativa'}
              </p>
              {r.score !== null ? <p>{r.score} de 5 estrellas</p> : null}
              <p className="feedback-body">{r.body || 'Sin comentario'}</p>
              {role === 'administrator' ? (
                <Button onClick={() => setActing(true)}>
                  {r.kind === 'review' ? 'Moderar publicación' : 'Responder o cambiar estado'}
                </Button>
              ) : null}
            </article>
          ) : null}
        </ResourceState>
        <h2>Historial y respuestas</h2>
        <ResourceState {...events}>
          {events.data ? (
            <>
              <ol className="feedback-history">
                {events.data.items.map((e) => (
                  <li key={e.version}>
                    <strong>
                      {e.actor} · {feedbackStatusLabels[e.status]}
                    </strong>
                    <p className="feedback-body">{e.message}</p>
                    <time dateTime={e.createdAt}>
                      {new Date(e.createdAt).toLocaleString('es-NI', {
                        timeZone: 'America/Managua',
                      })}
                    </time>
                  </li>
                ))}
              </ol>
              <Pagination {...events.data} onPage={(next) => setParams({ page: String(next) })} />
            </>
          ) : null}
        </ResourceState>
        {acting && r ? (
          <FeedbackAction
            r={r}
            close={() => setActing(false)}
            saved={() => {
              resource.reload();
              events.reload();
            }}
          />
        ) : null}
      </div>
    </>
  );
}
function FeedbackAction({
  r,
  close,
  saved,
}: {
  r: FeedbackRecord;
  close: () => void;
  saved: () => void;
}) {
  const statuses =
    r.kind === 'review'
      ? ['approved', 'hidden'].filter((s) => s !== r.status)
      : r.status === 'resolved'
        ? ['in_review']
        : r.status === 'pending'
          ? ['pending', 'in_review']
          : ['in_review', 'resolved'];
  return (
    <AdminForm
      title={r.kind === 'review' ? 'Moderar publicación' : 'Responder o cambiar estado'}
      close={close}
      save={async (f, key) => {
        await feedbackService.act(
          r.id,
          feedbackActionSchema.parse({
            version: r.version,
            status: formText(f, 'status'),
            message: formText(f, 'message'),
          }),
          key,
        );
        saved();
      }}
    >
      <Notice>
        {r.kind === 'review'
          ? 'Revisa que el comentario no revele datos sensibles. Aprobar lo hace visible en el portal; ocultar lo retira y conserva el historial.'
          : 'La respuesta y el motivo serán visibles para el propietario y quedarán en el historial. Reabrir no borra la resolución previa.'}
      </Notice>
      <SelectField label="Estado resultante" name="status" required defaultValue={statuses[0]}>
        {statuses.map((s) => (
          <option key={s} value={s}>
            {feedbackStatusLabels[s]}
          </option>
        ))}
      </SelectField>
      <TextareaField
        label={r.kind === 'review' ? 'Motivo de moderación' : 'Respuesta o motivo'}
        name="message"
        rows={5}
        required
        maxLength={4000}
      />
    </AdminForm>
  );
}
