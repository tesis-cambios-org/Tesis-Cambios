# Fase 1 — base técnica y sistema de diseño

Fecha de ejecución: 12/12/2026. Alcance autorizado: preparar una base ejecutable; detenerse antes del portal público completo y los módulos de negocio.

Estado final: completada. Lint, tipos, formato y compilación correctos; 7 pruebas de contratos/API y 10 pruebas de navegador superadas. Capturas finales inspeccionadas. Fase 2 sin iniciar.

## Implementación

- `apps/web`: React/TypeScript/Vite, rutas declarativas, errores globales y 404, carga diferida de la base visual y paneles, navegación responsive, fuente local e iconografía Lucide.
- `apps/api`: Fastify, configuración de entorno validada, endpoint `/api/v1/health`, errores normalizados y cierre ordenado. Sin endpoints de negocio.
- `packages/contracts`: Zod/TypeScript para salud, errores, roles, urgencia, estados y contratos preliminares de sesión/paginación. Esquema del formulario de referencia compartido.
- Tokens de color, tipografía, espacio, radios, movimiento y capas. Tres layouts: público, propietario y operativo; el operativo se adapta a tres roles.
- Componentes: marca, banner configurable, botones/enlaces, campos/selectores, avisos, badges, carga/vacío, tabla, paginación/filtros de referencia y diálogo nativo con foco modal.
- Servicios frontend separados del renderizado: cliente HTTP con timeout/abort y errores normalizados; adaptadores API/demo para salud. Por defecto consulta la API real y distingue una respuesta demo.
- Configuración de TypeScript estricto, ESLint, Prettier, workspaces, lockfile, gitignore, entornos de ejemplo y pruebas unitarias/integración/navegador.

## Rutas

| Ruta | Comportamiento real en fase 1 |
|---|---|
| `/` | Presentación de la base del proyecto, con aviso de alcance |
| `/base` | Componentes interactivos, tabla del plan, layouts y conexión API |
| `/base/propietario/*` | Preview del layout del propietario, sin sesión ni datos privados |
| `/base/veterinario/*`, `/base/caja/*`, `/base/administracion/*` | Previews operativos con navegación funcional y contenido pendiente |
| `/servicios`, `/equipo`, `/nosotros` | Estados honestos de preparación para fase 2 |
| `/contacto` | Ubicación conocida y campos de contacto pendientes de confirmar, sin datos inventados |
| `/acceso`, `/propietario/*`, `/veterinario/*`, `/caja/*`, `/administracion/*` | Explican que el acceso aún no está habilitado; no solicitan credenciales |
| `/privacidad`, `/terminos` | Contenido pendiente de validación; no se inventa un texto legal |
| Cualquier otra | Página no encontrada con salida navegable |

No hay «cambio de rol» real. Los previews no son un mecanismo de seguridad ni sustituyen permisos del servidor. Las rutas anidadas del preview son referencias de navegación y no gestionan entidades.

## Diferencias intencionales frente al ZIP

Se conservan DM Sans, identidad naranja/carbón, retícula y capas visuales. Se reemplazan duplicación/CDN, anclas sin destino y alertas de falso guardado por componentes/rutas y estados explícitos. No se han implementado carrusel fotográfico, contenido institucional, testimonios ni equipo sticky: corresponden a fase 2. No se descargaron fotos sin verificar autorización.

No se muestran las cifras, pacientes, perfiles, precios ni números de contacto de demostración del ZIP como datos reales. La tabla de etapas usa metadatos del proyecto; el formulario solo valida localmente y declara que no guarda/envía.

## Límites

Sin DB ni persistencia, autenticación, gestión de usuarios, envío de correo, archivos clínicos, citas, clínica, inventario o cobros. PostgreSQL será integrado por módulo. No hay simulación de seguridad o ventas reales. La comprobación de salud es liveness de API, no readiness de todos los servicios.

Los resultados de verificaciones y el estado final se registran en TESTING.md y PROGRESS.md. No se publicó ni desplegó el proyecto.
