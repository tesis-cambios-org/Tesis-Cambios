import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { petSpeciesLabels, type Pet } from '@el-flaco/contracts';
import { ArrowRight } from 'lucide-react';
import { PageBanner } from '../../components/PageBanner';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { Dialog } from '../../components/ui/Dialog';
import { ownerService } from '../../services/owner';
import { useResource } from './use-resource';
import { PetPhoto, ResourceState } from './OwnerComponents';
import { dateLabel } from './format';

export default function PetDetailPage() {
  const { id = '' } = useParams();
  const resource = useResource(useCallback((signal) => ownerService.pet(id, signal), [id]));
  return (
    <>
      {resource.loading || resource.error ? (
        <PageBanner title="Perfil de mascota" variant="compact" />
      ) : null}
      <ResourceState {...resource}>
        {resource.data ? (
          <PetDetail
            key={`${resource.data.id}:${resource.data.version}`}
            initial={resource.data}
            reload={resource.reload}
          />
        ) : null}
      </ResourceState>
    </>
  );
}
function PetDetail({ initial, reload }: { initial: Pet; reload: () => void }) {
  const [pet, setPet] = useState(initial);
  const location = useLocation();
  const [message, setMessage] = useState(
    String((location.state as { saved?: string } | null)?.saved ?? ''),
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [selection, setSelection] = useState<{ file: File; url: string } | null>(null);
  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.url);
    },
    [selection],
  );
  async function action(run: () => Promise<Pet>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setPet(await run());
      setMessage(success);
      setSelection(null);
      setConfirm(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }
  async function upload() {
    if (!selection) return;
    setBusy(true);
    setError('');
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]!);
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        reader.readAsDataURL(selection.file);
      });
      await action(
        () =>
          ownerService.upload(pet.id, {
            version: pet.version,
            contentType: selection.file.type,
            data,
          }),
        'La fotografía se guardó.',
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo leer el archivo.');
      setBusy(false);
    }
  }
  const sex = { female: 'Hembra', male: 'Macho', unknown: 'Sin especificar' }[pet.sex];
  return (
    <>
      <PageBanner
        title={pet.name}
        description={`${pet.species === 'other' ? pet.speciesOther : petSpeciesLabels[pet.species]}${pet.breed ? ` · ${pet.breed}` : ''}`}
        variant="compact"
        actions={
          pet.active ? (
            <ButtonLink to={`/propietario/mascotas/${pet.id}/editar`}>Editar datos</ButtonLink>
          ) : undefined
        }
      />
      <section className="container section">
        <Link className="text-link" to="/propietario/mascotas">
          Volver a mis mascotas
        </Link>
        {message ? <Notice tone="success">{message}</Notice> : null}
        {error ? (
          <Notice tone="error">
            {error}
            <Button variant="secondary" onClick={reload}>
              Recargar datos
            </Button>
          </Notice>
        ) : null}
        <div className="pet-detail-grid">
          <div>
            <PetPhoto pet={pet} large />
            {pet.active ? (
              <div className="pet-photo-controls">
                <FormField
                  key={pet.version}
                  label="Fotografía de la mascota"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  hint="Opcional. JPEG, PNG o WebP estática, hasta 5 MiB y 16 megapíxeles."
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    setSelection(null);
                    setError('');
                    if (!file) return;
                    if (
                      file.size > 5 * 1024 * 1024 ||
                      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
                    ) {
                      setError('Elige un archivo JPEG, PNG o WebP de hasta 5 MiB.');
                      return;
                    }
                    setSelection({ file, url: URL.createObjectURL(file) });
                  }}
                />
                {selection ? (
                  <>
                    <img
                      className="pet-photo-preview"
                      src={selection.url}
                      alt="Vista previa de la fotografía seleccionada"
                    />
                    <Button disabled={busy} onClick={() => void upload()}>
                      {busy ? 'Guardando…' : 'Guardar fotografía'}
                    </Button>
                    <Button variant="quiet" disabled={busy} onClick={() => setSelection(null)}>
                      Descartar selección
                    </Button>
                  </>
                ) : null}
                {pet.hasPhoto ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      void action(
                        () => ownerService.removePhoto(pet.id, pet.version),
                        'La fotografía se retiró.',
                      )
                    }
                  >
                    Retirar fotografía
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div>
            <span className="status-badge">
              {pet.active ? 'Mascota activa' : 'Mascota desactivada'}
            </span>
            <h2>Datos de identificación</h2>
            <dl className="pet-data">
              <div>
                <dt>Sexo</dt>
                <dd>{sex}</dd>
              </div>
              <div>
                <dt>{pet.birthDate ? 'Nacimiento' : 'Edad aproximada declarada'}</dt>
                <dd>
                  {pet.birthDate
                    ? dateLabel(pet.birthDate)
                    : `${pet.approximateAgeMonths} meses al ${dateLabel(pet.ageAsOf!)}`}
                </dd>
              </div>
              <div>
                <dt>Color</dt>
                <dd>{pet.color || 'Sin especificar'}</dd>
              </div>
              <div>
                <dt>Esterilización</dt>
                <dd>{{ yes: 'Sí', no: 'No', unknown: 'Sin especificar' }[pet.sterilized]}</dd>
              </div>
            </dl>
            <h2>Antecedentes declarados</h2>
            <p className="muted">
              Información aportada por ti; no es un diagnóstico ni una medición clínica.
            </p>
            <dl className="pet-data pet-data--full">
              <div>
                <dt>Rasgos particulares</dt>
                <dd>{pet.markings || 'Sin datos declarados'}</dd>
              </div>
              <div>
                <dt>Alergias conocidas</dt>
                <dd>{pet.allergies || 'Sin datos declarados'}</dd>
              </div>
              <div>
                <dt>Observaciones</dt>
                <dd>{pet.observations || 'Sin observaciones'}</dd>
              </div>
            </dl>
          </div>
        </div>
        <section className="pet-clinical">
          <h2>Su seguimiento</h2>
          <p>Consulta únicamente los registros publicados para esta mascota.</p>
          <nav aria-label="Seguimiento de la mascota">
            {[
              ['history', 'Historial clínico'],
              ['vaccines', 'Vacunación y desparasitación'],
              ['prescriptions', 'Recetas'],
              ['exams', 'Exámenes y resultados'],
            ].map(([section, label]) => (
              <Link key={section} to={`/propietario/mascotas/${pet.id}/registros/${section}`}>
                {label}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </section>
        <section className="pet-lifecycle">
          <div>
            <h2>{pet.active ? 'Desactivar este perfil' : 'El historial permanece disponible'}</h2>
            <p>
              {pet.active
                ? 'Puedes desactivar el perfil y reactivarlo después. Su información y sus citas existentes se conservan; no se cancelan automáticamente.'
                : 'Su información se conserva. Reactiva el perfil para editar los datos o la fotografía.'}
            </p>
          </div>
          <Button variant="secondary" disabled={busy} onClick={() => setConfirm(true)}>
            {pet.active ? 'Desactivar mascota' : 'Reactivar mascota'}
          </Button>
        </section>
      </section>
      <Dialog
        open={confirm}
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
        title={pet.active ? '¿Desactivar esta mascota?' : '¿Reactivar esta mascota?'}
      >
        <p>{pet.name}: su perfil y su historial se conservarán.</p>
        {pet.active ? (
          <p>
            Las citas y solicitudes pendientes se conservarán. Puedes revisarlas en Mis citas;
            desactivar este perfil no las cancela.
          </p>
        ) : null}
        <div className="owner-form-actions">
          <Button
            disabled={busy}
            onClick={() =>
              void action(
                () => ownerService.status(pet.id, { active: !pet.active, version: pet.version }),
                pet.active
                  ? 'La mascota se desactivó. Su información se conserva.'
                  : 'La mascota se reactivó.',
              )
            }
          >
            {busy
              ? 'Guardando…'
              : pet.active
                ? 'Confirmar desactivación'
                : 'Confirmar reactivación'}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>
            Cancelar
          </Button>
        </div>
      </Dialog>
    </>
  );
}
