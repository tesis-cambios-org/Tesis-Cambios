import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { staffInvitationInputSchema } from '@el-flaco/contracts';
import { adminService } from '../../services/administration';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice, EmptyState } from '../../components/ui/Feedback';
import { AdminForm, ReasonField } from './AdminComponents';
import { adminRoleLabels, formText } from './admin-model';
export function InvitationsPage() {
  const [query, setQuery] = useSearchParams(),
    page = Math.max(1, Number(query.get('page')) || 1),
    [create, setCreate] = useState(false),
    [revoke, setRevoke] = useState<string | null>(null),
    [message, setMessage] = useState('');
  const r = useResource(
    useCallback((signal: AbortSignal) => adminService.invitations('page=' + page, signal), [page]),
  );
  return (
    <>
      <p className="eyebrow">Altas autorizadas</p>
      <div className="admin-heading">
        <div>
          <h1>Invitaciones de personal</h1>
          <p>
            Administración elige el correo y rol; la persona verifica su cuenta y acepta la
            invitación.
          </p>
        </div>
        <Button onClick={() => setCreate(true)}>Crear invitación</Button>
      </div>
      <Notice>
        Vigencia técnica: 7 días. En este entorno se comparten localmente las instrucciones:
        registrarse en /registro, verificar el correo capturado e ingresar en /personal/activacion.
        Crear la invitación no envía correo externo ni crea una contraseña.
      </Notice>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Invitaciones">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Correo y rol</th>
                  <th>Estado</th>
                  <th>Vence</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {r.data.items.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>{x.email}</strong>
                      <span>{adminRoleLabels[x.role]}</span>
                    </td>
                    <td>
                      {x.accepted
                        ? 'Aceptada'
                        : !x.active
                          ? 'Revocada'
                          : x.expired
                            ? 'Vencida'
                            : 'Pendiente'}
                    </td>
                    <td>
                      {new Date(x.expiresAt).toLocaleString('es-NI', {
                        timeZone: 'America/Managua',
                      })}
                    </td>
                    <td>
                      {x.active && !x.accepted ? (
                        <Button
                          variant="secondary"
                          onClick={() => setRevoke(x.id)}
                          aria-label={'Revocar invitación de ' + x.email}
                        >
                          Revocar
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin invitaciones">
            Crea una invitación para incorporar personal con verificación y aceptación propias.
          </EmptyState>
        )}
        {r.data ? (
          <Pagination
            page={page}
            total={r.data.total}
            pageSize={20}
            onPage={(p) => setQuery({ page: String(p) })}
          />
        ) : null}
      </ResourceState>
      {create ? (
        <AdminForm
          title="Nueva invitación de personal"
          close={() => setCreate(false)}
          submitLabel="Crear invitación"
          save={async (f, key) => {
            await adminService.invite(
              staffInvitationInputSchema.parse({
                email: formText(f, 'email'),
                role: formText(f, 'role'),
                reason: formText(f, 'reason'),
              }),
              key,
            );
            setMessage(
              'Invitación registrada. La persona debe registrarse, verificar su correo y aceptar desde /personal/activacion.',
            );
            r.reload();
          }}
        >
          <FormField
            name="email"
            label="Correo del personal"
            type="email"
            required
            maxLength={254}
          />
          <SelectField name="role" label="Rol asignado" required defaultValue="veterinarian">
            <option value="veterinarian">Veterinario</option>
            <option value="cashier">Cajero</option>
            <option value="administrator">Administrador</option>
          </SelectField>
          <ReasonField />
        </AdminForm>
      ) : null}
      {revoke ? (
        <AdminForm
          title="Revocar invitación"
          close={() => setRevoke(null)}
          submitLabel="Confirmar revocación"
          save={async (f, key) => {
            await adminService.revoke(revoke, { reason: formText(f, 'reason') }, key);
            setMessage('Invitación revocada.');
            r.reload();
          }}
        >
          <p>
            La persona ya no podrá aceptar esta invitación. Las cuentas existentes se conservan.
          </p>
          <ReasonField />
        </AdminForm>
      ) : null}
    </>
  );
}
export function StaffActivationPage() {
  const r = useResource(useCallback((signal: AbortSignal) => adminService.pending(signal), []));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false),
    [accept, setAccept] = useState(false);
  const key = useRef(crypto.randomUUID());
  return (
    <div className="container section admin-activation">
      <p className="eyebrow">Incorporación de personal</p>
      <h1>Activar acceso de personal</h1>
      <p>
        Solo puedes aceptar una invitación dirigida al correo verificado de esta sesión y si tu
        cuenta aún no tiene mascotas ni atenciones.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? (
        <Notice tone="success">
          Invitación aceptada. Tu sesión anterior se cerró por el cambio de rol. Inicia sesión de
          nuevo para acceder a tus herramientas.
        </Notice>
      ) : (
        <ResourceState {...r}>
          {r.data?.items.length ? (
            r.data.items.map((x) => (
              <form
                className="admin-panel"
                key={x.id}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!accept) return;
                  setBusy(true);
                  setError('');
                  try {
                    await adminService.accept(x.id, key.current);
                    setDone(true);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'No se pudo aceptar.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <h2>{adminRoleLabels[x.role]}</h2>
                <p>{x.email}</p>
                <label className="admin-toggle">
                  <input
                    type="checkbox"
                    required
                    checked={accept}
                    onChange={(e) => setAccept(e.target.checked)}
                  />
                  Acepto incorporarme con este rol y sus permisos.
                </label>
                <Button type="submit" disabled={busy || !accept}>
                  {busy ? 'Activando…' : 'Aceptar invitación'}
                </Button>
              </form>
            ))
          ) : (
            <EmptyState title="Sin invitación vigente">
              Comprueba el correo de la sesión o solicita a administración revisar la invitación.
            </EmptyState>
          )}
        </ResourceState>
      )}
      <ButtonLink to="/acceso" variant="secondary">
        Ir al acceso
      </ButtonLink>
    </div>
  );
}
