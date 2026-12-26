import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import {
  contentSaveSchema,
  contentPublishSchema,
  contentWithdrawSchema,
  type contentRecordSchema,
} from '@el-flaco/contracts';
import type { z } from 'zod';
import { contentService } from '../../services/content';
import { useResource } from '../owner/use-resource';
import { ResourceState } from '../owner/OwnerComponents';
import { AdminForm, ReasonField } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import { TextareaField } from '../../components/ui/FormField';
import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Feedback';
import '../../styles/administration.css';
import '../../styles/feedback.css';
type ContentRecord = z.infer<typeof contentRecordSchema>;
const names = {
  home: 'Presentación de inicio',
  about: 'Nosotros, misión y visión',
  contact: 'Contacto',
};
const fieldNames: Record<string, string> = {
  heading: 'Título',
  description: 'Descripción',
  mission: 'Misión',
  vision: 'Visión',
  address: 'Dirección',
  location: 'Ubicación',
  phone: 'Teléfono',
  email: 'Correo electrónico',
};
const fields = {
  home: ['heading', 'description'],
  about: ['heading', 'description', 'mission', 'vision'],
  contact: ['address', 'location', 'phone', 'email'],
};
export default function ContentPage() {
  const r = useResource(useCallback((signal: AbortSignal) => contentService.list(signal), []));
  const [editing, setEditing] = useState<{
    record: ContentRecord;
    action: 'save' | 'publish' | 'withdraw';
  } | null>(null);
  return (
    <>
      <p className="eyebrow">Portal público</p>
      <h1>Contenido y publicación</h1>
      <p>Guarda borradores y revisa el texto antes de publicarlo. Guardar no cambia el portal.</p>
      <Link to="/administracion">Administración</Link>
      <Notice>
        Sin información institucional precargada. Publica solo contenido validado; no conviertas
        propuestas o datos de prueba en datos confirmados. Imágenes, banners y perfiles visuales de
        demostración mantienen su identificación. Contacto solo incluye dirección, ubicación,
        teléfono y correo.
      </Notice>
      <ResourceState {...r}>
        <div className="feedback-list">
          {r.data?.items.map((item) => (
            <article className="feedback-card" key={item.key}>
              <h2>{names[item.key]}</h2>
              <p>
                {item.published
                  ? `Publicado · revisión ${item.publishedVersion}`
                  : 'Sin publicación · el portal conserva su estado demostrativo o pendiente'}
              </p>
              <h3>Borrador actual</h3>
              {item.draft ? (
                <dl>
                  {Object.entries(item.draft)
                    .filter(([k]) => k !== 'key')
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>
                          <strong>{fieldNames[k]}</strong>
                        </dt>
                        <dd className="feedback-body">{v}</dd>
                      </div>
                    ))}
                </dl>
              ) : (
                <p>Aún no hay borrador.</p>
              )}
              <div className="admin-actions">
                <Button
                  variant="secondary"
                  onClick={() => setEditing({ record: item, action: 'save' })}
                >
                  Editar {names[item.key]}
                </Button>
                {item.draft ? (
                  <Button onClick={() => setEditing({ record: item, action: 'publish' })}>
                    Publicar {names[item.key]}
                  </Button>
                ) : null}
                {item.published ? (
                  <Button
                    variant="secondary"
                    onClick={() => setEditing({ record: item, action: 'withdraw' })}
                  >
                    Retirar publicación
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </ResourceState>
      {editing ? (
        <AdminForm
          title={`${editing.action === 'save' ? 'Editar' : editing.action === 'publish' ? 'Publicar' : 'Retirar'} ${names[editing.record.key]}`}
          close={() => setEditing(null)}
          submitLabel={
            editing.action === 'save'
              ? 'Guardar borrador'
              : editing.action === 'publish'
                ? 'Publicar contenido'
                : 'Retirar contenido'
          }
          save={async (f, requestKey) => {
            const record = editing.record,
              reason = formText(f, 'reason');
            if (editing.action === 'save') {
              const value: Record<string, string> = { key: record.key };
              for (const field of fields[record.key]) value[field] = formText(f, field);
              await contentService.save(
                record.key,
                contentSaveSchema.parse({ version: record.version, reason, value }),
                requestKey,
              );
            } else {
              const body = {
                version: record.version,
                reason,
                ...(editing.action === 'publish' ? { confirmed: f.get('confirmed') === 'on' } : {}),
              };
              await contentService.action(
                record.key,
                editing.action,
                editing.action === 'publish'
                  ? contentPublishSchema.parse(body)
                  : contentWithdrawSchema.parse(body),
                requestKey,
              );
            }
            r.reload();
          }}
        >
          {editing.action === 'save' ? (
            fields[editing.record.key].map((field) => (
              <TextareaField
                key={field}
                label={fieldNames[field] ?? field}
                name={field}
                required
                rows={field === 'description' || field === 'mission' || field === 'vision' ? 4 : 2}
                maxLength={
                  field === 'email'
                    ? 254
                    : field === 'phone'
                      ? 40
                      : field === 'address'
                        ? 500
                        : field === 'location' || field === 'heading'
                          ? 160
                          : 2000
                }
                defaultValue={
                  editing.record.draft
                    ? String(
                        (editing.record.draft as unknown as Record<string, string>)[field] ?? '',
                      )
                    : ''
                }
              />
            ))
          ) : editing.action === 'publish' ? (
            <>
              <Notice>
                Se publicará el borrador que acabas de revisar, sustituyendo la publicación
                anterior. No se publican catálogos operativos ni datos de pacientes.
              </Notice>
              <label className="checkbox-field">
                <input type="checkbox" name="confirmed" required /> Confirmo que revisé y validé
                estos datos para su publicación.
              </label>
            </>
          ) : (
            <Notice>
              El portal volverá a mostrar la propuesta de demostración o datos pendientes; el
              borrador y la auditoría se conservan.
            </Notice>
          )}
          <ReasonField />
        </AdminForm>
      ) : null}
    </>
  );
}
