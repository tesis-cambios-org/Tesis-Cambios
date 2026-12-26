import { PublicReviews } from '../feedback/PublicReviews';
import { usePublishedContent } from '../content/context';
import { ArrowRight, Heart, ClipboardList, MessageCircle } from 'lucide-react';
import { Link } from 'react-router';
import { HeroCarousel } from './HeroCarousel';
import { VetStory } from './VetStory';
import { ContactInformation, DemoNote, PublicImage, ServiceIcon } from './PublicComponents';
import { publicCatalog } from '../../services/public-catalog';

export default function HomePage() {
  const published = usePublishedContent().items.find((v) => v.key === 'home');
  return (
    <>
      <HeroCarousel />
      <section className="container section home-services" aria-labelledby="home-services-title">
        <div className="home-services__visual">
          <PublicImage
            name="care-guinea-pig"
            alt="Imagen ilustrativa de un cobayo durante una revisión veterinaria"
          />
          <div className="photo-note">
            <Heart size={22} aria-hidden="true" />
            <div>
              <strong>Cuidado para cada compañero.</strong>
              <span>Imagen de demostración</span>
            </div>
          </div>
        </div>
        <div className="home-services__copy">
          <span className="eyebrow">Cerca de ti y de su bienestar</span>
          <h2 id="home-services-title">Su salud, en buenas manos.</h2>
          <p>
            Desde la prevención hasta el seguimiento clínico, conoce las opciones de atención para
            tu mascota.
          </p>
          <DemoNote>Catálogo de servicios de demostración.</DemoNote>
          <div className="home-service-list">
            {publicCatalog.services.map((service) => (
              <Link to={`/servicios/${service.slug}`} key={service.slug}>
                <ServiceIcon service={service} />
                <span>{service.name}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <Link className="text-link" to="/servicios">
            Explorar todos los servicios <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <VetStory />
      <section className="container section about-preview" aria-labelledby="about-preview-title">
        <div>
          <span className="eyebrow">El Flaco · Chinandega</span>
          <h2 id="about-preview-title">
            {published?.heading ?? 'Cerca de quienes son parte de tu familia.'}
          </h2>
          <p>
            {published?.description ??
              'Clínica y farmacia veterinaria en un mismo proyecto de atención para animales de compañía.'}
          </p>
          {!published ? (
            <p>
              Queremos que cada visita sea un espacio para escuchar, comprender y orientar el
              cuidado de tu mascota.
            </p>
          ) : null}
          {!published ? (
            <DemoNote>Presentación institucional propuesta; pendiente de validación.</DemoNote>
          ) : null}
          <Link className="text-link" to="/nosotros">
            Conoce El Flaco <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <figure>
          <PublicImage
            name="clinic"
            alt="Recepción veterinaria ilustrativa; no corresponde a las instalaciones reales"
          />
          <figcaption>
            Imagen ilustrativa de una clínica. No representa las instalaciones reales.
          </figcaption>
        </figure>
      </section>
      <section className="care-values">
        <div className="container care-values__grid">
          <div>
            <Heart aria-hidden="true" />
            <h3>Trato cercano</h3>
            <p>Escuchar a cada familia y conocer a su mascota.</p>
          </div>
          <div>
            <ClipboardList aria-hidden="true" />
            <h3>Cuidado con continuidad</h3>
            <p>Una propuesta para conectar la atención y su seguimiento.</p>
          </div>
          <div>
            <MessageCircle aria-hidden="true" />
            <h3>Orientación clara</h3>
            <p>Explicar cada paso y acompañar las preguntas.</p>
          </div>
        </div>
      </section>
      <PublicReviews preview />
      <div className="contact-band">
        <ContactInformation home />
      </div>
    </>
  );
}
