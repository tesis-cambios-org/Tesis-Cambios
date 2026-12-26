import { useCallback, useRef, useState, useId, type FormEvent, type RefObject } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  petInputSchema,
  petUpdateSchema,
  profileInputSchema,
  petSpeciesLabels,
  type Pet,
  type OwnerProfile,
} from '@el-flaco/contracts';
import { z } from 'zod';
import { PageBanner } from '../../components/PageBanner';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { ownerService } from '../../services/owner';
import { AuthError } from '../../services/auth';
import { useAuth } from '../auth/context';
import { useResource } from './use-resource';
import { ResourceState } from './OwnerComponents';

type Errors = Record<string, string[] | undefined>;
export function TextAreaField({
  label,
  name,
  defaultValue = '',
  maxLength,
  error,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  maxLength: number;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name={name}
        defaultValue={defaultValue}
        maxLength={maxLength}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? id + '-error' : undefined}
      />
      {error ? (
        <p className="field-error" id={id + '-error'}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
function useFormFeedback(form: RefObject<HTMLFormElement | null>) {
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  function invalid(fields: Errors, text = 'Revisa los campos indicados.') {
    setErrors(fields);
    setMessage(text);
    const first = Object.keys(fields)[0];
    if (first)
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(),
      );
  }
  function failed(error: unknown) {
    if (error instanceof AuthError) {
      invalid(error.fields, error.message);
      setConflict(error.code === 'VERSION_CONFLICT' || error.code === 'IDEMPOTENCY_CONFLICT');
    } else setMessage(error instanceof Error ? error.message : 'No se pudo guardar.');
  }
  return { errors, message, busy, conflict, setBusy, setMessage, setErrors, invalid, failed };
}
export function PetFormPage() {
  const { id } = useParams();
  const resource = useResource(
    useCallback((signal) => (id ? ownerService.pet(id, signal) : Promise.resolve(null)), [id]),
  );
  return (
    <>
      <PageBanner
        title={id ? 'Editar mascota' : 'Registrar mascota'}
        description="Datos de identificación y antecedentes que conoces. Las mediciones las registra el veterinario."
        variant="compact"
      />
      <ResourceState {...resource}>
        <PetEditor
          key={resource.data ? `${resource.data.id}:${resource.data.version}` : 'new'}
          pet={resource.data ?? undefined}
          reload={resource.reload}
        />
      </ResourceState>
    </>
  );
}
function PetEditor({ pet, reload }: { pet?: Pet; reload: () => void }) {
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const feedback = useFormFeedback(form);
  const [key] = useState(() => crypto.randomUUID());
  const [ageMode, setAgeMode] = useState(
    pet?.approximateAgeMonths !== null && pet?.approximateAgeMonths !== undefined
      ? 'estimated'
      : 'birth',
  );
  const [species, setSpecies] = useState(pet?.species ?? 'dog');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    feedback.setMessage('');
    feedback.setErrors({});
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const raw = {
      ...fields,
      birthDate: ageMode === 'birth' ? fields.birthDate : null,
      approximateAgeMonths:
        ageMode === 'estimated' && fields.approximateAgeMonths !== ''
          ? Number(fields.approximateAgeMonths)
          : null,
      ...(pet ? { version: pet.version } : {}),
    };
    delete (raw as Record<string, unknown>).ageMode;
    const parsed = (pet ? petUpdateSchema : petInputSchema).safeParse(raw);
    if (!parsed.success) {
      feedback.invalid(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    feedback.setBusy(true);
    try {
      const result = pet
        ? await ownerService.update(pet.id, parsed.data)
        : await ownerService.create(parsed.data, key);
      navigate(`/propietario/mascotas/${result.id}`, {
        replace: true,
        state: {
          saved: pet
            ? 'Cambios guardados.'
            : 'Mascota registrada. Ahora puedes añadir su fotografía.',
        },
      });
    } catch (error) {
      feedback.failed(error);
    } finally {
      feedback.setBusy(false);
    }
  }
  if (pet && !pet.active)
    return (
      <section className="container section">
        <Notice>Esta mascota está desactivada. Su perfil y su historial se conservan.</Notice>
        <ButtonLink to={`/propietario/mascotas/${pet.id}`}>Ver perfil y reactivar</ButtonLink>
      </section>
    );
  const err = (name: string) => feedback.errors[name]?.[0];
  return (
    <section className="container section owner-editor">
      <form ref={form} onSubmit={(event) => void submit(event)} noValidate>
        {feedback.message ? <Notice tone="error">{feedback.message}</Notice> : null}
        {feedback.conflict ? (
          <Button type="button" variant="secondary" onClick={reload}>
            Recargar y descartar mis cambios
          </Button>
        ) : null}
        <fieldset disabled={feedback.busy}>
          <legend>Identificación</legend>
          <div className="owner-form-grid">
            <FormField
              label="Nombre de la mascota"
              name="name"
              defaultValue={pet?.name}
              required
              maxLength={80}
              error={err('name')}
            />
            <SelectField
              label="Especie"
              name="species"
              value={species}
              onChange={(event) => setSpecies(event.target.value as typeof species)}
              required
              error={err('species')}
            >
              {Object.entries(petSpeciesLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            {species === 'other' ? (
              <FormField
                label="¿Qué especie es?"
                name="speciesOther"
                defaultValue={pet?.speciesOther}
                required
                maxLength={60}
                error={err('speciesOther')}
              />
            ) : (
              <input type="hidden" name="speciesOther" value="" />
            )}
            <FormField
              label="Raza"
              name="breed"
              defaultValue={pet?.breed}
              maxLength={80}
              hint="Si no la conoces, puedes dejarla vacía."
              error={err('breed')}
            />
            <SelectField
              label="Sexo"
              name="sex"
              defaultValue={pet?.sex ?? 'unknown'}
              error={err('sex')}
            >
              <option value="unknown">No lo sé</option>
              <option value="female">Hembra</option>
              <option value="male">Macho</option>
            </SelectField>
            <FormField
              label="Color"
              name="color"
              defaultValue={pet?.color}
              maxLength={100}
              error={err('color')}
            />
            <SelectField
              label="Esterilización"
              name="sterilized"
              defaultValue={pet?.sterilized ?? 'unknown'}
              error={err('sterilized')}
            >
              <option value="unknown">No lo sé</option>
              <option value="yes">Sí</option>
              <option value="no">No</option>
            </SelectField>
          </div>
        </fieldset>
        <fieldset disabled={feedback.busy}>
          <legend>Edad</legend>
          <SelectField
            label="¿Cómo indicarás su edad?"
            value={ageMode}
            onChange={(event) => setAgeMode(event.target.value)}
          >
            <option value="birth">Conozco la fecha de nacimiento</option>
            <option value="estimated">Indicar una edad aproximada</option>
          </SelectField>
          {ageMode === 'birth' ? (
            <FormField
              label="Fecha de nacimiento"
              name="birthDate"
              type="date"
              required
              defaultValue={pet?.birthDate ?? ''}
              max={new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' })}
              error={err('birthDate')}
            />
          ) : (
            <>
              <FormField
                label="Edad aproximada en meses"
                name="approximateAgeMonths"
                type="number"
                min={0}
                max={1200}
                step={1}
                required
                defaultValue={pet?.approximateAgeMonths ?? ''}
                hint="Por ejemplo: 2 años equivalen a 24 meses. La estimación quedará fechada al guardarla."
                error={err('approximateAgeMonths') ?? err('birthDate')}
              />
            </>
          )}
        </fieldset>
        <fieldset disabled={feedback.busy}>
          <legend>Rasgos y antecedentes declarados</legend>
          <p>Son datos que tú aportas. No sustituyen una evaluación clínica.</p>
          <TextAreaField
            label="Manchas, marcas y rasgos particulares"
            name="markings"
            defaultValue={pet?.markings}
            maxLength={500}
            error={err('markings')}
          />
          <TextAreaField
            label="Alergias conocidas"
            name="allergies"
            defaultValue={pet?.allergies}
            maxLength={1500}
            error={err('allergies')}
          />
          <TextAreaField
            label="Observaciones"
            name="observations"
            defaultValue={pet?.observations}
            maxLength={2000}
            error={err('observations')}
          />
        </fieldset>
        <p className="muted">La fotografía se añade desde el perfil después de guardar.</p>
        <div className="owner-form-actions">
          <Button type="submit" disabled={feedback.busy}>
            {feedback.busy ? 'Guardando…' : pet ? 'Guardar cambios' : 'Registrar mascota'}
          </Button>
          <ButtonLink
            variant="secondary"
            to={pet ? `/propietario/mascotas/${pet.id}` : '/propietario/mascotas'}
          >
            Cancelar
          </ButtonLink>
        </div>
      </form>
      <aside className="owner-form-aside">
        <h2>Un perfil, toda su historia.</h2>
        <p>
          Puedes actualizar estos datos cuando lo necesites. Las consultas, vacunas, recetas y
          exámenes los publica el personal autorizado.
        </p>
        <p>Desactivar una mascota conserva su perfil y su historial; no elimina registros.</p>
      </aside>
    </section>
  );
}
export function OwnerProfilePage() {
  const resource = useResource(useCallback((signal) => ownerService.profile(signal), []));
  return (
    <>
      <PageBanner
        title="Mi perfil"
        description="Mantén tus datos de contacto actualizados."
        variant="compact"
      />
      <ResourceState {...resource}>
        {resource.data ? (
          <ProfileEditor
            key={resource.data.version}
            initial={resource.data}
            reload={resource.reload}
          />
        ) : null}
      </ResourceState>
    </>
  );
}
function ProfileEditor({ initial, reload }: { initial: OwnerProfile; reload: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const feedback = useFormFeedback(form);
  const { changed } = useAuth();
  const [saved, setSaved] = useState(false);
  const [version, setVersion] = useState(initial.version);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    feedback.setMessage('');
    feedback.setErrors({});
    setSaved(false);
    const parsed = profileInputSchema.safeParse({
      ...Object.fromEntries(new FormData(event.currentTarget)),
      version,
    });
    if (!parsed.success) {
      feedback.invalid(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    feedback.setBusy(true);
    try {
      const result = await ownerService.updateProfile(parsed.data);
      setVersion(result.version);
      setSaved(true);
      await changed();
    } catch (error) {
      feedback.failed(error);
    } finally {
      feedback.setBusy(false);
    }
  }
  const err = (name: string) => feedback.errors[name]?.[0];
  return (
    <section className="container section owner-editor">
      <form ref={form} noValidate onSubmit={(event) => void submit(event)}>
        {saved ? <Notice tone="success">Tu perfil se actualizó.</Notice> : null}
        {feedback.message ? <Notice tone="error">{feedback.message}</Notice> : null}
        {feedback.conflict ? (
          <Button type="button" variant="secondary" onClick={reload}>
            Recargar y descartar mis cambios
          </Button>
        ) : null}
        <fieldset disabled={feedback.busy}>
          <legend>Datos personales</legend>
          <div className="owner-form-grid">
            <FormField
              label="Nombres"
              name="firstName"
              autoComplete="given-name"
              defaultValue={initial.firstName}
              required
              maxLength={80}
              error={err('firstName')}
            />
            <FormField
              label="Apellidos"
              name="lastName"
              autoComplete="family-name"
              defaultValue={initial.lastName}
              required
              maxLength={100}
              error={err('lastName')}
            />
            <FormField
              label="Teléfono"
              name="phone"
              autoComplete="tel"
              type="tel"
              defaultValue={initial.phone}
              required
              maxLength={25}
              error={err('phone')}
            />
            <FormField
              label="Fecha de nacimiento"
              name="birthDate"
              type="date"
              autoComplete="bday"
              defaultValue={initial.birthDate}
              required
              error={err('birthDate')}
            />
          </div>
        </fieldset>
        <div className="owner-readonly">
          <h2>Correo verificado</h2>
          <p>{initial.email}</p>
          <p>
            El correo identifica tu cuenta. Este formulario no modifica el correo ni tu contraseña.
          </p>
        </div>
        <div className="owner-form-actions">
          <Button type="submit" disabled={feedback.busy}>
            {feedback.busy ? 'Guardando…' : 'Guardar perfil'}
          </Button>
          <Link className="text-link" to="/seguridad">
            Gestionar mis sesiones
          </Link>
        </div>
      </form>
      <aside className="owner-form-aside">
        <h2>Seguridad de tu cuenta</h2>
        <p>Revisa los dispositivos con acceso y cierra las sesiones que ya no necesites.</p>
        <ButtonLink variant="secondary" to="/seguridad">
          Ver mis sesiones
        </ButtonLink>
        <p>
          <Link className="text-link" to="/recuperar-contrasena">
            Restablecer mi contraseña
          </Link>
        </p>
      </aside>
    </section>
  );
}
