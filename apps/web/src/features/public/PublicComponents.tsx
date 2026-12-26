import { Link } from 'react-router';
import {
  ArrowRight,
  Stethoscope,
  Syringe,
  ShieldCheck,
  Microscope,
  Heart,
  PawPrint,
  MapPin,
  Phone,
  Mail,
} from 'lucide-react';
import { publicCatalog, type PublicService, type PublicVet } from '../../services/public-catalog';
import { usePublishedContent } from '../content/context';

export function PublicImage({
  name,
  alt,
  className = '',
  eager = false,
  sizes = '(min-width: 1024px) 50vw, 100vw',
}: {
  name: string;
  alt: string;
  className?: string;
  eager?: boolean;
  sizes?: string;
}) {
  const wide = name.startsWith('hero-') ? 1536 : name.startsWith('vet-') ? 1024 : 1280;
  return (
    <img
      className={className}
      src={`/assets/images/${name}-${wide}.webp`}
      srcSet={`/assets/images/${name}-640.webp 640w, /assets/images/${name}-${wide}.webp ${wide}w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
      width={name.startsWith('vet-') ? 1024 : 1536}
      height={name.startsWith('vet-') ? 1280 : 1024}
    />
  );
}
export function DemoNote({
  children = 'Servicios, tarifas y perfiles de demostración. Pendientes de validación por la clínica.',
}: {
  children?: React.ReactNode;
}) {
  return (
    <p className="demo-note">
      <span className="demo-dot" aria-hidden="true" />
      {children}
    </p>
  );
}
export function ServiceIcon({ service }: { service: PublicService }) {
  const Icon = {
    stethoscope: Stethoscope,
    syringe: Syringe,
    shield: ShieldCheck,
    microscope: Microscope,
    heart: Heart,
    paw: PawPrint,
  }[service.icon];
  return <Icon size={24} strokeWidth={1.7} aria-hidden="true" />;
}
export function ServiceCard({ service }: { service: PublicService }) {
  return (
    <article className="service-card" data-service={service.slug}>
      <div className="service-card__top">
        <span className="service-icon">
          <ServiceIcon service={service} />
        </span>
        <span className="eyebrow">{service.category}</span>
      </div>
      <h2>
        <Link to={`/servicios/${service.slug}`}>{service.name}</Link>
      </h2>
      <p>{service.summary}</p>
      <div className="service-card__bottom">
        <span>
          {service.price}
          <small>Tarifa de demostración</small>
        </span>
        <Link
          className="round-link"
          to={`/servicios/${service.slug}`}
          aria-label={`Ver ${service.name.toLowerCase()}`}
        >
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
export function VetCard({ vet }: { vet: PublicVet }) {
  return (
    <article className="vet-card" data-vet={vet.slug}>
      <Link className="vet-card__image" to={`/equipo/${vet.slug}`} tabIndex={-1} aria-hidden="true">
        <PublicImage
          name={vet.image}
          alt=""
          sizes="(min-width: 1024px) 30vw, (min-width: 600px) 50vw, 100vw"
        />
      </Link>
      <div className="vet-card__body">
        <span className="eyebrow">Perfil de demostración</span>
        <h2>
          <Link to={`/equipo/${vet.slug}`}>{vet.name}</Link>
        </h2>
        <p>{vet.specialty}</p>
        <Link className="text-link" to={`/equipo/${vet.slug}`}>
          Conocer perfil <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
export function ContactInformation({ home = false }: { home?: boolean }) {
  const published = usePublishedContent().items.find((v) => v.key === 'contact');
  return (
    <section
      className={`container section contact-section ${home ? 'home-contact' : ''}`}
      aria-labelledby="contact-title"
    >
      <div>
        <span className="eyebrow">Chinandega, Nicaragua</span>
        <h2 id="contact-title">Información de contacto</h2>
        <p className="muted">
          {published
            ? 'Información publicada por administración.'
            : 'La dirección exacta, el teléfono y el correo institucional están pendientes de confirmación.'}
        </p>
      </div>
      <dl className="contact-list">
        <div>
          <dt>
            <MapPin aria-hidden="true" />
            Dirección
          </dt>
          <dd>{published?.address ?? 'Pendiente de confirmación'}</dd>
        </div>
        <div>
          <dt>
            <MapPin aria-hidden="true" />
            Ubicación
          </dt>
          <dd>{published?.location ?? 'Chinandega, Nicaragua'}</dd>
        </div>
        <div>
          <dt>
            <Phone aria-hidden="true" />
            Teléfono
          </dt>
          <dd>{published?.phone ?? 'Pendiente de confirmación'}</dd>
        </div>
        <div>
          <dt>
            <Mail aria-hidden="true" />
            Correo electrónico
          </dt>
          <dd>{published?.email ?? 'Pendiente de confirmación'}</dd>
        </div>
      </dl>
    </section>
  );
}
export function Breadcrumbs({
  parent,
  label,
}: {
  parent: 'Servicios' | 'Nuestro equipo';
  label: string;
}) {
  return (
    <nav className="container breadcrumbs" aria-label="Ubicación en el sitio">
      <ol>
        <li>
          <Link to="/">Inicio</Link>
        </li>
        <li>
          <Link to={parent === 'Servicios' ? '/servicios' : '/equipo'}>{parent}</Link>
        </li>
        <li aria-current="page">{label}</li>
      </ol>
    </nav>
  );
}
export function RelatedVets({ service }: { service: PublicService }) {
  const vets = publicCatalog.vets.filter((vet) =>
    (service.vets as readonly string[]).includes(vet.slug),
  );
  return (
    <section className="container section related-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Conoce sus perfiles</span>
          <h2>El equipo que acompaña este cuidado</h2>
        </div>
        <Link className="text-link" to="/equipo">
          Todo el equipo <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <DemoNote>
        Perfiles e imágenes de demostración; no identifican al personal real de la clínica.
      </DemoNote>
      <div className="vet-grid">
        {vets.map((vet) => (
          <VetCard key={vet.slug} vet={vet} />
        ))}
      </div>
    </section>
  );
}
