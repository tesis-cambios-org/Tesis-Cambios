import { useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { ArrowRight, Check, CalendarDays, ArrowUpRight } from 'lucide-react';
import { PageBanner } from '../../components/PageBanner';
import { ButtonLink } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/Feedback';
import { publicCatalog, findService, findVet, bookingLink } from '../../services/public-catalog';
import {
  Breadcrumbs,
  DemoNote,
  PublicImage,
  RelatedVets,
  ServiceCard,
  VetCard,
} from './PublicComponents';
import { NotFoundPage } from './BasePages';
import { useAuth } from '../auth/context';

export function ServicesPage() {
  const [category, setCategory] = useState('Todos');
  const categories = ['Todos', ...new Set(publicCatalog.services.map((item) => item.category))];
  const services = publicCatalog.services.filter(
    (item) => category === 'Todos' || item.category === category,
  );
  return (
    <>
      <PageBanner
        title="Cuidado para cada etapa de su vida."
        description="Conoce los servicios de atención, prevención y diagnóstico para tu mascota."
        image={{
          src: '/assets/images/hero-dog-1536.webp',
          alt: 'Fotografía ilustrativa de atención a un perro',
          focalPoint: '70% 45%',
        }}
      />
      <section className="container section catalog-section" aria-labelledby="services-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Servicios veterinarios</span>
            <h2 id="services-title">Encuentra el cuidado que necesita.</h2>
          </div>
        </div>
        <DemoNote />
        <div className="filter-bar" role="group" aria-label="Filtrar servicios por categoría">
          {categories.map((item) => (
            <button
              className="filter-button"
              key={item}
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <p className="results-count" role="status">
          {services.length} {services.length === 1 ? 'servicio' : 'servicios'}
        </p>
        <div className="service-grid">
          {services.map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}
        </div>
        <p className="catalog-footnote">
          Los precios son referencias de demostración, no cotizaciones. Procedimientos, medicamentos
          y exámenes adicionales requieren valoración y confirmación.
        </p>
      </section>
    </>
  );
}
export function ServiceDetailPage() {
  const { slug } = useParams();
  const service = findService(slug);
  if (!service) return <NotFoundPage />;
  return (
    <>
      <PageBanner
        title={service.name}
        description={service.summary}
        image={{
          src: '/assets/images/hero-cat-1536.webp',
          alt: 'Imagen ilustrativa de un gato en atención veterinaria',
          focalPoint: '70% 50%',
        }}
      />
      <Breadcrumbs parent="Servicios" label={service.name} />
      <section className="container section detail-layout">
        <div className="detail-main">
          <span className="eyebrow">{service.category}</span>
          <h2>Un cuidado pensado para tu mascota.</h2>
          <p className="lead">{service.description}</p>
          <h3>¿Qué contempla esta atención?</h3>
          <ul className="check-list">
            {service.includes.map((item) => (
              <li key={item}>
                <Check size={19} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <h3>Antes de la visita</h3>
          <p>
            Ten a mano los antecedentes de tu mascota, sus registros de atención y cualquier
            indicación previa. La clínica confirmará si el servicio requiere alguna preparación
            específica.
          </p>
          <p className="muted">
            La información de esta página es orientativa y de demostración. La atención y las
            indicaciones se definen durante la valoración profesional.
          </p>
        </div>
        <aside className="booking-summary" aria-label="Referencia del servicio">
          <span className="eyebrow">Referencia de demostración</span>
          <p className="service-price">{service.price}</p>
          <p>
            Tarifa provisional. Confirma el costo y el alcance con la clínica antes de la atención.
          </p>
          <hr />
          <div className="booking-summary__row">
            <CalendarDays size={21} aria-hidden="true" />
            <p>La disponibilidad se habilitará con el módulo de citas.</p>
          </div>
          <ButtonLink to={bookingLink(service.slug)}>
            Agendar este servicio <ArrowUpRight size={18} aria-hidden="true" />
          </ButtonLink>
          <small>Esta acción todavía no registra una cita.</small>
        </aside>
      </section>
      <RelatedVets service={service} />
    </>
  );
}
export function TeamPage() {
  const [area, setArea] = useState('Todos');
  const areas = ['Todos', ...new Set(publicCatalog.vets.map((vet) => vet.area))];
  const vets = publicCatalog.vets.filter((vet) => area === 'Todos' || vet.area === area);
  return (
    <>
      <PageBanner
        title="Personas que acompañan su bienestar."
        description="Conoce los perfiles y las áreas de atención de nuestro equipo."
        image={{
          src: '/assets/images/clinic-1280.webp',
          alt: 'Imagen ilustrativa de una recepción veterinaria',
        }}
      />
      <section className="container section catalog-section" aria-labelledby="directory-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Nuestro equipo</span>
            <h2 id="directory-title">Un cuidado que empieza por escuchar.</h2>
          </div>
        </div>
        <DemoNote>
          Todos los nombres, biografías y retratos son de demostración; no identifican al personal
          real de la clínica.
        </DemoNote>
        <div className="filter-bar" role="group" aria-label="Filtrar equipo por área">
          {areas.map((item) => (
            <button
              className="filter-button"
              key={item}
              aria-pressed={area === item}
              onClick={() => setArea(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <p className="results-count" role="status">
          {vets.length} {vets.length === 1 ? 'perfil' : 'perfiles'}
        </p>
        <div className="vet-grid">
          {vets.map((vet) => (
            <VetCard key={vet.slug} vet={vet} />
          ))}
        </div>
      </section>
    </>
  );
}
export function VetDetailPage() {
  const { slug } = useParams();
  const vet = findVet(slug);
  if (!vet) return <NotFoundPage />;
  const services = publicCatalog.services.filter((service) =>
    (service.vets as readonly string[]).includes(vet.slug),
  );
  return (
    <>
      <PageBanner title={vet.name} description={vet.specialty} variant="compact" />
      <Breadcrumbs parent="Nuestro equipo" label={vet.name} />
      <section className="container section profile-layout">
        <figure className="profile-portrait">
          <PublicImage
            name={vet.image}
            alt={`Retrato ilustrativo del perfil de ${vet.name}`}
            eager
          />
          <figcaption>
            Retrato generado para demostración. No representa al personal real.
          </figcaption>
        </figure>
        <div className="profile-content">
          <span className="eyebrow">Perfil de demostración</span>
          <h2>{vet.introduction}</h2>
          <p className="lead">{vet.biography}</p>
          <h3>Su enfoque de atención</h3>
          <p>{vet.approach}</p>
          <div className="profile-validation">
            <h3>Información por confirmar</h3>
            <p>
              La formación, las credenciales profesionales y los horarios deben ser validados por la
              clínica antes de publicar un perfil institucional.
            </p>
          </div>
          <ButtonLink to={bookingLink(undefined, vet.slug)}>
            Consultar agenda <ArrowUpRight size={18} aria-hidden="true" />
          </ButtonLink>
          <p className="muted">La reserva se habilitará en la fase de citas.</p>
        </div>
      </section>
      <section className="container section related-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Áreas relacionadas</span>
            <h2>Servicios de este perfil</h2>
          </div>
          <Link className="text-link" to="/servicios">
            Todos los servicios <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <DemoNote />
        <div className="service-grid">
          {services.map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}
        </div>
      </section>
    </>
  );
}
export function BookingPendingPage() {
  const { state } = useAuth();
  const [params] = useSearchParams();
  const service = findService(params.get('servicio') ?? undefined);
  const vet = findVet(params.get('veterinario') ?? undefined);
  const destination =
    '/propietario/citas/nueva' + (params.toString() ? '?' + params.toString() : '');
  if (state.status === 'authenticated' && state.user.role === 'owner')
    return <Navigate to={destination} replace />;
  return (
    <>
      <PageBanner
        title="Agendar una cita"
        description="El próximo paso para acompañar el cuidado de tu mascota."
        variant="compact"
      />
      <section className="container section booking-pending">
        <EmptyState
          title="Solicita una cita desde tu cuenta"
          action={<ButtonLink to={destination}>Continuar con mi cuenta</ButtonLink>}
        >
          Necesitas una cuenta de propietario verificada y una mascota activa. Podrás consultar
          horarios y enviar una solicitud pendiente de confirmación. Agenda de pruebas; no se ha
          creado ninguna solicitud al abrir este enlace.
        </EmptyState>
        {service || vet ? (
          <div className="selection-summary">
            <h2>Tu referencia de consulta</h2>
            <p>Selección de demostración que se muestra en este enlace; no es una reserva.</p>
            <dl>
              {service ? (
                <div>
                  <dt>Servicio</dt>
                  <dd>{service.name}</dd>
                </div>
              ) : null}
              {vet ? (
                <div>
                  <dt>Perfil</dt>
                  <dd>{vet.name}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : null}
      </section>
    </>
  );
}
