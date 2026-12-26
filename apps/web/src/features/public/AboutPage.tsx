import { ArrowRight, Heart, MessageCircle, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import { publicCatalog } from '../../services/public-catalog';
import { PublicImage, DemoNote } from './PublicComponents';
import { usePublishedContent } from '../content/context';

export default function AboutPage() {
  const published = usePublishedContent().items.find((v) => v.key === 'about');
  return (
    <>
      <PageBanner
        title="Cerca de ti. Cerca de su bienestar."
        description="Clínica y Farmacia Veterinaria El Flaco, Chinandega, Nicaragua."
        image={{
          src: '/assets/images/hero-rabbit-1536.webp',
          alt: 'Imagen ilustrativa de atención a un conejo',
          focalPoint: '70% 50%',
        }}
      />
      <section className="container section about-preview">
        <div>
          <span className="eyebrow">Conoce El Flaco</span>
          <h2>{published?.heading ?? 'Un mismo espacio para acompañar su cuidado.'}</h2>
          <p className="lead">
            {published?.description ??
              'El proyecto reúne atención clínica y farmacia veterinaria para animales de compañía en Chinandega.'}
          </p>
          {!published ? (
            <p>
              La propuesta busca conectar la visita, las indicaciones y el seguimiento, con una
              comunicación clara entre los profesionales y las familias.
            </p>
          ) : null}
          {!published ? (
            <DemoNote>
              Los textos institucionales son una propuesta de demostración y están pendientes de
              aprobación por la clínica.
            </DemoNote>
          ) : null}
          <Link className="text-link" to="/equipo">
            Conocer al equipo <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <figure>
          <PublicImage
            name="clinic"
            alt="Recepción de clínica ilustrativa, no corresponde a las instalaciones reales"
          />
          <figcaption>
            Imagen generada de demostración; no representa las instalaciones de El Flaco.
          </figcaption>
        </figure>
      </section>
      <section className="institution-band">
        <div className="container section institution-grid">
          <div>
            <span className="eyebrow">Nuestra razón de ser</span>
            <h2>{published ? 'Misión' : 'Misión propuesta'}</h2>
            <p>{published?.mission ?? publicCatalog.institution.mission}</p>
          </div>
          <div>
            <span className="eyebrow">Hacia dónde queremos ir</span>
            <h2>{published ? 'Visión' : 'Visión propuesta'}</h2>
            <p>{published?.vision ?? publicCatalog.institution.vision}</p>
          </div>
          {!published ? (
            <DemoNote>Contenido institucional de demostración, pendiente de validación.</DemoNote>
          ) : null}
        </div>
      </section>
      <section className="container section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Una propuesta de atención</span>
            <h2>El cuidado se construye en cada visita.</h2>
          </div>
        </div>
        <div className="care-values__grid">
          <div>
            <Heart aria-hidden="true" />
            <h3>Bienestar animal</h3>
            <p>Considerar las necesidades de cada mascota y su etapa de vida.</p>
          </div>
          <div>
            <MessageCircle aria-hidden="true" />
            <h3>Comunicación cercana</h3>
            <p>Escuchar las preguntas y explicar las indicaciones con claridad.</p>
          </div>
          <div>
            <ClipboardList aria-hidden="true" />
            <h3>Seguimiento ordenado</h3>
            <p>Conectar la atención con los antecedentes y próximos cuidados.</p>
          </div>
        </div>
      </section>
    </>
  );
}
