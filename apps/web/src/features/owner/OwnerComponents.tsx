import { PawPrint, ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { petSpeciesLabels, type Pet } from '@el-flaco/contracts';
import { ownerService } from '../../services/owner';
import { Button } from '../../components/ui/Button';
import { LoadingState, Notice } from '../../components/ui/Feedback';
import type { ReactNode } from 'react';

export function ResourceState({
  loading,
  error,
  reload,
  children,
}: {
  loading: boolean;
  error?: string;
  reload: () => void;
  children: ReactNode;
}) {
  if (loading)
    return (
      <div className="container section">
        <LoadingState>Cargando tu información…</LoadingState>
      </div>
    );
  if (error)
    return (
      <div className="container section">
        <Notice tone="error">{error}</Notice>
        <Button variant="secondary" onClick={reload}>
          Volver a cargar
        </Button>
      </div>
    );
  return children;
}
export function PetPhoto({ pet, large = false }: { pet: Pet; large?: boolean }) {
  return (
    <div className={`pet-photo ${large ? 'pet-photo--large' : ''}`}>
      {pet.hasPhoto ? (
        <img
          src={ownerService.photoUrl(pet.id, pet.version)}
          alt={`Fotografía de ${pet.name}`}
          width={large ? 400 : 240}
          height={large ? 400 : 240}
        />
      ) : (
        <PawPrint aria-label="Sin fotografía" role="img" size={large ? 72 : 42} />
      )}
    </div>
  );
}
export function PetCard({ pet }: { pet: Pet }) {
  return (
    <article className="pet-card">
      <Link className="pet-card-link" to={`/propietario/mascotas/${pet.id}`}>
        <PetPhoto pet={pet} />
        <div>
          <h2>{pet.name}</h2>
          <p>
            {pet.species === 'other' ? pet.speciesOther : petSpeciesLabels[pet.species]}
            {pet.breed ? ` · ${pet.breed}` : ''}
          </p>
          <span className={`status-badge ${pet.active ? 'status-badge--success' : ''}`}>
            {pet.active ? 'Activa' : 'Desactivada'}
          </span>
          <span className="pet-card-cta">
            Ver perfil <ArrowRight size={18} aria-hidden="true" />
          </span>
        </div>
      </Link>
    </article>
  );
}
export function Pagination({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  if (total <= pageSize && page === 1) return null;
  return (
    <nav className="owner-pagination" aria-label="Paginación">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Anterior
      </Button>
      <span>
        Página {page} de {Math.max(1, Math.ceil(total / pageSize))}
      </span>
      <Button
        variant="secondary"
        disabled={page * pageSize >= total}
        onClick={() => onPage(page + 1)}
      >
        Siguiente
      </Button>
    </nav>
  );
}
