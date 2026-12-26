import { findService, findVet } from '../services/public-catalog';

const pages: Record<string, [string, string]> = {
  '/propietario': ['Mi espacio', 'Tus mascotas y tu cuenta en El Flaco.'],
  '/propietario/mascotas': [
    'Mis mascotas',
    'Perfiles de tus mascotas y sus antecedentes declarados.',
  ],
  '/propietario/mascotas/nueva': [
    'Registrar mascota',
    'Crea el perfil de una mascota en tu cuenta.',
  ],
  '/propietario/perfil': ['Mi perfil', 'Datos personales de tu propia cuenta.'],
  '/propietario/notificaciones': ['Notificaciones', 'Cambios reales de tu perfil y tus mascotas.'],
  '/propietario/pagos': [
    'Mis pagos',
    'Consulta los comprobantes de tus atenciones cobradas en caja.',
  ],
  '/propietario/citas': ['Mis citas', 'Solicitudes de cita y seguimiento de horarios y estados.'],
  '/propietario/citas/nueva': [
    'Solicitar una cita',
    'Selecciona mascota, servicio, veterinario y horario. Agenda de pruebas.',
  ],
  '/': [
    'Clínica y Farmacia Veterinaria en Chinandega',
    'Conoce los servicios, el equipo y la propuesta de atención de El Flaco. Portal académico con contenido de demostración.',
  ],
  '/servicios': [
    'Servicios veterinarios',
    'Explora servicios de atención clínica, prevención y diagnóstico. Catálogo y tarifas de demostración.',
  ],
  '/equipo': [
    'Nuestro equipo',
    'Conoce las áreas de atención y los perfiles veterinarios de demostración de El Flaco.',
  ],
  '/nosotros': [
    'Conoce El Flaco',
    'Una propuesta de atención clínica y farmacia veterinaria para animales de compañía en Chinandega, Nicaragua.',
  ],
  '/contacto': [
    'Contacto',
    'Ubicación y datos de contacto de El Flaco en Chinandega. Dirección, teléfono y correo pendientes de confirmación.',
  ],
  '/agendar': [
    'Agendar una cita',
    'Solicita una cita desde tu cuenta de propietario verificada. Agenda de pruebas.',
  ],
  '/base': ['Base visual', 'Componentes y estructuras de referencia del prototipo académico.'],
  '/acceso': ['Iniciar sesión', 'Accede a El Flaco con una cuenta verificada. Entorno académico.'],
  '/registro': [
    'Registro de propietario',
    'Crea una cuenta de propietario y verifica tu correo. Utiliza datos de prueba.',
  ],
  '/verificar-correo': [
    'Verifica tu correo',
    'Confirma tu correo o solicita un nuevo enlace de verificación.',
  ],
  '/recuperar-contrasena': [
    'Recupera tu acceso',
    'Solicita un enlace para restablecer tu contraseña.',
  ],
  '/restablecer-contrasena': [
    'Nueva contraseña',
    'Crea una nueva contraseña mediante tu enlace de recuperación.',
  ],
  '/seguridad': ['Seguridad de tu cuenta', 'Gestiona las sesiones de tu propia cuenta.'],
  '/privacidad': [
    'Privacidad del prototipo',
    'Información provisional sobre el entorno académico y sus datos de prueba.',
  ],
  '/terminos': [
    'Condiciones del prototipo',
    'Condiciones académicas de uso; política institucional pendiente de validación.',
  ],
};
export function updateMetadata(pathname: string) {
  const normalized = pathname === '/' ? pathname : pathname.replace(/\/$/, '');
  const service = findService(normalized.match(/^\/servicios\/([^/]+)$/)?.[1]);
  const vet = findVet(normalized.match(/^\/equipo\/([^/]+)$/)?.[1]);
  const [title, description] = service
    ? [service.name, `${service.summary} Servicio y tarifa de demostración.`]
    : vet
      ? [vet.name, `${vet.specialty}. Perfil y retrato de demostración.`]
      : (pages[normalized] ??
        (pathname.startsWith('/base/')
          ? ['Vista de referencia', 'Preview sin sesión ni datos privados.']
          : /^\/(propietario|veterinario|caja|administracion)(\/|$)/.test(pathname)
            ? ['Mi espacio', 'Acceso personal protegido con sesión y permisos.']
            : ['Página no encontrada', 'Esta dirección no corresponde a una página del portal.']));
  document.title = `${title} · El Flaco`;
  function meta(name: string, content: string, property = false) {
    const attr = property ? 'property' : 'name';
    let element = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attr, name);
      document.head.append(element);
    }
    element.content = content;
  }
  meta('description', description);
  meta('robots', 'noindex, nofollow');
  meta('og:title', document.title, true);
  meta('og:description', description, true);
  meta('og:type', 'website', true);
  meta('og:locale', 'es_NI', true);
  meta('og:site_name', 'El Flaco · Prototipo académico', true);
  meta(
    'og:image:alt',
    'Imagen ilustrativa de atención veterinaria a un perro. Prototipo académico.',
    true,
  );
  meta('twitter:card', 'summary_large_image');
  // Absolute social URLs and canonical require a configured origin; never invent a domain.
  const configured = import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined;
  let origin: string | undefined;
  try {
    const url = new URL(configured ?? '');
    if (url.protocol === 'https:' || url.protocol === 'http:') origin = url.origin;
  } catch {
    /* Local prototype has no canonical origin. */
  }
  document.head.querySelector('link[rel="canonical"]')?.remove();
  document.head.querySelector('meta[property="og:url"]')?.remove();
  document.head.querySelector('meta[property="og:image"]')?.remove();
  if (origin) {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = `${origin}${pathname}`;
    document.head.append(canonical);
    meta('og:url', canonical.href, true);
    meta('og:image', `${origin}/assets/images/social-preview.webp`, true);
  }
}
