import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { feedbackService } from '../../services/feedback';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import { PageBanner } from '../../components/PageBanner';
import '../../styles/feedback.css';
export function PublicReviews({ preview = false }: { preview?: boolean }) {
  const [params, setParams] = useSearchParams(),
    page = preview ? 1 : Math.max(1, Number(params.get('page')) || 1);
  const resource = useResource(
    useCallback((signal: AbortSignal) => feedbackService.published(page, signal), [page]),
  );
  return (
    <section className="container section opinions" aria-labelledby="opinions-title">
      <h2 id="opinions-title">Opiniones publicadas</h2>
      <p>
        Valoraciones de consultas completadas, aprobadas por administración. En este prototipo se
        utilizan datos de prueba.
      </p>
      <ResourceState {...resource}>
        {resource.data ? (
          <>
            <p>
              {resource.data.average === null
                ? 'Todavía no hay valoraciones aprobadas.'
                : `${resource.data.average.toFixed(2)} de 5 · ${resource.data.total} valoraciones aprobadas`}
            </p>
            <div className="opinion-grid">
              {(preview ? resource.data.items.slice(0, 3) : resource.data.items).map((r, i) => (
                <figure className="opinion" key={i}>
                  <p>{r.score} de 5 estrellas</p>
                  <blockquote>{r.comment || 'Sin comentario'}</blockquote>
                  <figcaption>
                    <strong>{r.firstName}</strong>
                    <span>Atención de {r.veterinarianName}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
            {!preview ? (
              <Pagination {...resource.data} onPage={(next) => setParams({ page: String(next) })} />
            ) : (
              <Link className="text-link" to="/opiniones">
                Ver todas las opiniones
              </Link>
            )}
          </>
        ) : null}
      </ResourceState>
    </section>
  );
}
export default function PublicReviewsPage() {
  return (
    <>
      <PageBanner
        title="Opiniones"
        description="Experiencias compartidas tras la atención, con publicación moderada."
        variant="compact"
      />
      <PublicReviews />
    </>
  );
}
