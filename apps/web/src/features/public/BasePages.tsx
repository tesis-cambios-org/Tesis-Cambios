import { PageBanner } from '../../components/PageBanner';
import { ButtonLink } from '../../components/ui/Button';
import { ContactInformation } from './PublicComponents';

export function ContactPage() {
  return (
    <>
      <PageBanner
        title="Contacto"
        description="Clínica y Farmacia Veterinaria El Flaco, Chinandega, Nicaragua."
        variant="compact"
        image={{
          src: '/assets/images/clinic-1280.webp',
          alt: 'Imagen ilustrativa de una clínica; no representa las instalaciones reales',
        }}
      />
      <ContactInformation />
    </>
  );
}
export function NotFoundPage() {
  return (
    <>
      <PageBanner
        title="No encontramos esta página"
        description="El enlace puede haber cambiado o la dirección no corresponde a una sección del proyecto."
        variant="compact"
      />
      <div className="container section">
        <ButtonLink to="/">Volver al inicio</ButtonLink>
      </div>
    </>
  );
}
