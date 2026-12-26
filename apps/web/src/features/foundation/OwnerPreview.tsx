import { useLocation } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import { ButtonLink } from '../../components/ui/Button';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { ownerNavigation } from '../../app/navigation';

export function OwnerPreview() {
  const { pathname } = useLocation();
  const current = ownerNavigation.find((item) => item.to === pathname);
  return (
    <>
      <PageBanner
        title={
          current?.to === '/base/propietario'
            ? 'El cuidado de tus mascotas, más cerca.'
            : (current?.label ?? 'Página no encontrada')
        }
        description="Vista de referencia del portal del propietario. Conserva la identidad y la navegación del sitio público."
        variant="compact"
      />
      <div className="container section preview-content">
        <Notice>
          Vista de diseño · No hay una sesión iniciada ni información de propietarios. Las funciones
          de este portal se desarrollarán a partir de la fase 4.
        </Notice>
        <EmptyState
          title={current ? 'Un espacio para cada mascota' : 'Esta vista no está disponible'}
          action={
            <ButtonLink to="/base" variant="secondary">
              Volver a la base visual
            </ButtonLink>
          }
        >
          {current
            ? 'Aquí se mostrará la información que corresponda a tu cuenta cuando estén disponibles la autenticación y la gestión de mascotas.'
            : 'Selecciona una de las secciones de navegación para continuar.'}
        </EmptyState>
      </div>
    </>
  );
}
