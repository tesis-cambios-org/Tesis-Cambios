import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  adminAccountInputSchema,
  adminPetInputSchema,
  adminPetCreateSchema,
  petSpeciesLabels,
  type AdminAccount,
  type AdminPet,
} from '@el-flaco/contracts';
import { adminService } from '../../services/administration';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice, EmptyState, StatusBadge } from '../../components/ui/Feedback';
import { AdminForm, AdminFilters, ReasonField, OwnerReference } from './AdminComponents';
import { adminRoleLabels, formText, formFlag } from './admin-model';

function AccountEditor({
  item,
  close,
  saved,
}: {
  item: AdminAccount;
  close: () => void;
  saved: () => void;
}) {
  return (
    <AdminForm
      title={'Editar cuenta · ' + item.firstName}
      close={close}
      save={async (f, key) => {
        await adminService.saveAccount(
          item.id,
          adminAccountInputSchema.parse({
            version: item.version,
            firstName: formText(f, 'firstName'),
            lastName: formText(f, 'lastName'),
            phone: formText(f, 'phone'),
            birthDate: formText(f, 'birthDate'),
            role: formText(f, 'role'),
            active: formFlag(f, 'active'),
            reason: formText(f, 'reason'),
          }),
          key,
        );
        saved();
      }}
    >
      <p>
        {item.email} · {item.verified ? 'Correo verificado' : 'Verificación pendiente'}. El correo y
        la contraseña se administran mediante los flujos de identidad.
      </p>
      <div className="admin-form-grid">
        <FormField
          name="firstName"
          label="Nombres"
          defaultValue={item.firstName}
          required
          maxLength={80}
        />
        <FormField
          name="lastName"
          label="Apellidos"
          defaultValue={item.lastName}
          required
          maxLength={100}
        />
        <FormField
          name="phone"
          label="Teléfono"
          defaultValue={item.phone}
          required
          maxLength={30}
        />
        <FormField
          name="birthDate"
          label="Nacimiento"
          type="date"
          defaultValue={item.birthDate}
          required
        />
      </div>
      <SelectField name="role" label="Rol" defaultValue={item.role}>
        {Object.entries(adminRoleLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </SelectField>
      <p>
        Cambiar el rol requiere correo verificado y una cuenta sin mascotas ni atenciones.
        Desactivar revoca sesiones; las atenciones vigentes deben resolverse antes.
      </p>
      <label className="admin-toggle">
        <input name="active" type="checkbox" defaultChecked={item.active} />
        Cuenta activa
      </label>
      <ReasonField />
    </AdminForm>
  );
}
export function AccountsPage({ scope }: { scope: 'owners' | 'staff' }) {
  const [query, setQuery] = useSearchParams(),
    q = query.get('q') ?? '',
    status = query.get('status') ?? 'all',
    page = Math.max(1, Number(query.get('page')) || 1);
  const [selected, setSelected] = useState<AdminAccount | null>(null),
    [message, setMessage] = useState('');
  const qs = new URLSearchParams({ q, status, page: String(page) }).toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => adminService.accounts(scope, qs, signal), [scope, qs]),
  );
  return (
    <>
      <p className="eyebrow">Directorio administrativo</p>
      <div className="admin-heading">
        <div>
          <h1>{scope === 'owners' ? 'Propietarios' : 'Personal'}</h1>
          <p>Identificación, estado de cuenta y permisos de los cuatro roles.</p>
        </div>
        {scope === 'staff' ? (
          <ButtonLink to="/administracion/invitaciones">Alta de personal</ButtonLink>
        ) : null}
      </div>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <AdminFilters
        key={qs}
        q={q}
        status={status}
        change={(q, status) => setQuery({ q, status })}
      />
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div
            className="admin-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Directorio de cuentas"
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th>Rol y estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {r.data.items.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>
                        {x.firstName} {x.lastName}
                      </strong>
                      <span>{x.email}</span>
                      <span>{x.phone}</span>
                    </td>
                    <td>
                      {adminRoleLabels[x.role]}
                      <span>
                        <StatusBadge tone={x.active ? 'success' : 'neutral'}>
                          {x.active ? 'Activa' : 'Inactiva'}
                        </StatusBadge>
                      </span>
                      <small>{x.verified ? 'Correo verificado' : 'Correo sin verificar'}</small>
                    </td>
                    <td>
                      <div className="admin-actions">
                        <Button
                          variant="secondary"
                          onClick={() => setSelected(x)}
                          aria-label={'Editar cuenta de ' + x.email}
                        >
                          Editar
                        </Button>
                        {x.role === 'veterinarian' ? (
                          <Link to={'/administracion/horarios/' + x.id}>Horario y servicios</Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin cuentas para estos filtros">
            El registro de propietarios y las invitaciones de personal generan las cuentas del
            directorio.
          </EmptyState>
        )}
        {r.data ? (
          <Pagination
            page={page}
            total={r.data.total}
            pageSize={20}
            onPage={(p) => setQuery({ q, status, page: String(p) })}
          />
        ) : null}
      </ResourceState>
      {selected ? (
        <AccountEditor
          item={selected}
          close={() => setSelected(null)}
          saved={() => {
            setMessage('Cuenta actualizada.');
            r.reload();
          }}
        />
      ) : null}
    </>
  );
}
function PetEditor({
  item,
  close,
  saved,
}: {
  item: AdminPet;
  close: () => void;
  saved: () => void;
}) {
  return (
    <AdminForm
      title={'Identificación · ' + item.name}
      close={close}
      save={async (f, key) => {
        await adminService.savePet(
          item.id,
          adminPetInputSchema.parse({
            version: item.version,
            name: formText(f, 'name'),
            breed: formText(f, 'breed'),
            sex: formText(f, 'sex'),
            color: formText(f, 'color'),
            active: formFlag(f, 'active'),
            reason: formText(f, 'reason'),
          }),
          key,
        );
        saved();
      }}
    >
      <p>
        Propietario: {item.ownerName}. El vínculo de propiedad se conserva. Los datos clínicos se
        gestionan en el expediente autorizado.
      </p>
      <FormField
        name="name"
        label="Nombre de mascota"
        defaultValue={item.name}
        required
        maxLength={80}
      />
      <FormField name="breed" label="Raza" defaultValue={item.breed} maxLength={80} />
      <SelectField name="sex" label="Sexo" defaultValue={item.sex}>
        <option value="female">Hembra</option>
        <option value="male">Macho</option>
        <option value="unknown">Sin determinar</option>
      </SelectField>
      <FormField name="color" label="Color" defaultValue={item.color} maxLength={100} />
      <label className="admin-toggle">
        <input name="active" type="checkbox" defaultChecked={item.active} />
        Mascota activa
      </label>
      <p>Desactivar conserva citas, solicitudes e historia.</p>
      <ReasonField />
    </AdminForm>
  );
}
export function AdminPetsPage() {
  const [query, setQuery] = useSearchParams(),
    q = query.get('q') ?? '',
    status = query.get('status') ?? 'all',
    page = Math.max(1, Number(query.get('page')) || 1);
  const [selected, setSelected] = useState<AdminPet | null>(null),
    [create, setCreate] = useState(false),
    [message, setMessage] = useState('');
  const qs = new URLSearchParams({ q, status, page: String(page) }).toString();
  const r = useResource(useCallback((signal: AbortSignal) => adminService.pets(qs, signal), [qs]));
  return (
    <>
      <p className="eyebrow">Directorio administrativo</p>
      <h1>Mascotas</h1>
      <Button onClick={() => setCreate(true)}>Registrar mascota</Button>
      <p>Identificación y estado, con propietario conservado y sin acceso al contenido clínico.</p>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <AdminFilters
        key={qs}
        q={q}
        status={status}
        change={(q, status) => setQuery({ q, status })}
      />
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div
            className="admin-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Directorio de mascotas"
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mascota</th>
                  <th>Propietario</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {r.data.items.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>{x.name}</strong>
                      <span>{x.breed}</span>
                    </td>
                    <td>{x.ownerName}</td>
                    <td>
                      <StatusBadge tone={x.active ? 'success' : 'neutral'}>
                        {x.active ? 'Activa' : 'Inactiva'}
                      </StatusBadge>
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={() => setSelected(x)}
                        aria-label={'Editar mascota ' + x.name}
                      >
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin mascotas para estos filtros">
            Las mascotas registradas por los propietarios aparecerán aquí.
          </EmptyState>
        )}
        {r.data ? (
          <Pagination
            page={page}
            total={r.data.total}
            pageSize={20}
            onPage={(p) => setQuery({ q, status, page: String(p) })}
          />
        ) : null}
      </ResourceState>
      {selected ? (
        <PetEditor
          item={selected}
          close={() => setSelected(null)}
          saved={() => {
            setMessage('Mascota actualizada y aviso registrado para su propietario.');
            r.reload();
          }}
        />
      ) : null}
      {create ? (
        <PetCreate
          close={() => setCreate(false)}
          saved={() => {
            setMessage('Mascota registrada y aviso guardado para el propietario.');
            r.reload();
          }}
        />
      ) : null}
    </>
  );
}
function PetCreate({ close, saved }: { close: () => void; saved: () => void }) {
  const [species, setSpecies] = useState('dog'),
    [ageMode, setAgeMode] = useState('birth');
  return (
    <AdminForm
      title="Registrar mascota para un propietario"
      close={close}
      submitLabel="Registrar mascota"
      save={async (f, key) => {
        await adminService.createPet(
          adminPetCreateSchema.parse({
            ownerId: formText(f, 'ownerId'),
            name: formText(f, 'name'),
            species,
            speciesOther: species === 'other' ? formText(f, 'speciesOther') : '',
            breed: formText(f, 'breed'),
            sex: formText(f, 'sex'),
            birthDate: ageMode === 'birth' ? formText(f, 'birthDate') : null,
            approximateAgeMonths:
              ageMode === 'approximate' ? Number(formText(f, 'approximateAgeMonths')) : null,
            color: formText(f, 'color'),
            reason: formText(f, 'reason'),
          }),
          key,
        );
        saved();
      }}
    >
      <OwnerReference />
      <FormField label="Nombre de mascota" name="name" required maxLength={80} />
      <SelectField
        label="Especie"
        name="species"
        value={species}
        onChange={(e) => setSpecies(e.target.value)}
      >
        {Object.entries(petSpeciesLabels).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </SelectField>
      {species === 'other' ? (
        <FormField label="Otra especie" name="speciesOther" required maxLength={60} />
      ) : null}
      <FormField label="Raza" name="breed" maxLength={80} />
      <SelectField label="Sexo" name="sex" defaultValue="unknown">
        <option value="unknown">Sin determinar</option>
        <option value="female">Hembra</option>
        <option value="male">Macho</option>
      </SelectField>
      <SelectField
        label="Cómo indicar la edad"
        name="ageMode"
        value={ageMode}
        onChange={(e) => setAgeMode(e.target.value)}
      >
        <option value="birth">Fecha de nacimiento conocida</option>
        <option value="approximate">Edad aproximada en meses</option>
      </SelectField>
      {ageMode === 'birth' ? (
        <FormField label="Nacimiento de mascota" name="birthDate" type="date" required />
      ) : (
        <FormField
          label="Edad aproximada en meses"
          name="approximateAgeMonths"
          type="number"
          min={0}
          max={1200}
          step={1}
          required
        />
      )}
      <FormField label="Color" name="color" maxLength={100} />
      <p>
        El propietario podrá completar las declaraciones de salud en su portal. La esterilización se
        registra inicialmente como desconocida.
      </p>
      <ReasonField />
    </AdminForm>
  );
}
