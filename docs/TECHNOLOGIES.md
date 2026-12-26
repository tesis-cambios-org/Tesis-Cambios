# Tecnologías utilizadas

Clínica y Farmacia Veterinaria El Flaco. Documentación técnica para presentación académica, 15/12/2026. La aplicación implementa una sucursal y cuatro roles: propietario, veterinario, cajero y administrador.

Las versiones de bibliotecas siguientes corresponden a `package-lock.json`, no a una búsqueda de «la última versión». Los rangos de `package.json` expresan compatibilidad; el lockfile fija la instalación reproducible mediante `npm ci`. Las versiones del equipo no constituyen requisitos exactos para cualquier servidor.

## Arquitectura y organización

Se utiliza un monorepo con workspaces npm y tres paquetes: `apps/web` contiene la interfaz React; `apps/api`, el servidor Fastify; `packages/contracts`, los tipos y esquemas que comparten ambos. El backend es un monolito modular con rutas, casos de uso y repositorios PostgreSQL. Frontend y backend se compilan por separado y pueden alojarse independientemente, conservando un contrato HTTP común.

```mermaid
flowchart LR
  Usuario[Navegador] --> Web[React + TypeScript + Vite]
  Web -->|HTTP /api/v1| API[Fastify + Node.js]
  API --> Auth[Better Auth + Argon2id]
  API --> DB[(PostgreSQL)]
  API --> Correo[Captura local / SMTP configurable]
  Contratos[Zod + DTO compartidos] -.-> Web
  Contratos -.-> API
```

El diagrama representa el sistema funcional local. Publicar los archivos de React en Cloudflare no aloja automáticamente Fastify ni PostgreSQL. El despliegue de pruebas actual se describe en [CLOUDFLARE.md](CLOUDFLARE.md).

## Lenguajes y plataforma

| Tecnología | Versión comprobada | Uso concreto |
|---|---|---|
| TypeScript | 5.9.3 | Tipado de componentes, rutas, contratos, repositorios y pruebas. Se compila a JavaScript; los tipos no sustituyen validación de datos en ejecución. |
| JavaScript / Node.js | Node v24.21.0 en este equipo; proyecto exige >=22.12 | Ejecuta API, scripts, migraciones y herramientas de desarrollo. ESM mediante `type: module`. |
| HTML y CSS | Estándares del navegador | Estructura semántica, formularios, estilos, responsive, estados de foco y preferencia de movimiento reducido. |
| SQL / PostgreSQL | Serie 18 local | Persistencia relacional, restricciones, transacciones, bloqueos, agregados y auditoría. |
| npm workspaces | Gestor disponible con Node | Instala dependencias coordinadas, ejecuta scripts por paquete y mantiene un lockfile común. |

TypeScript ayuda a detectar incompatibilidades antes de ejecutar; Zod valida solicitudes/respuestas reales. PostgreSQL aporta integridad en servidor aun si dos usuarios confirman una operación al mismo tiempo. Estas son razones del diseño del proyecto, no una comparación de rendimiento con otros stacks.

## Interfaz de usuario

| Dependencia | Versión instalada | Responsabilidad |
|---|---|---|
| React / React DOM | 19.3.1 | Componentes, formularios, estados y renderizado del portal y paneles. |
| React Router | 7.18.7 | Rutas públicas/protegidas, navegación por rol y redirecciones. |
| Vite | 7.3.8 | Servidor local, recarga de desarrollo, procesamiento de recursos y compilación del frontend. Su preview es para revisión, no para servir producción. |
| Lucide React | 0.468.0 | Iconos SVG consistentes. |
| DM Sans variable | paquete 5.3.1 | Tipografía servida desde archivos locales, sin depender de Google Fonts durante la navegación. |
| Fetch API | Incluida en navegador | Comunicación HTTP con la API y manejo de estados de carga, error y reintento. |

Se usan componentes compartidos, CSS y tokens propios. La referencia visual ZIP empleaba Tailwind/CDN; eso no significa que Tailwind o esos CDN formen parte de la aplicación actual. No se usa Axios ni se almacena la sesión en localStorage. La navegación del propietario prolonga el portal público; los paneles operativos emplean sidebar. Identidad visual: naranja `#E86F25`, acción `#C45118`, carbón `#252F36` y fondo `#F8F7F4`.

## API, identidad y archivos

| Dependencia | Versión instalada | Responsabilidad |
|---|---|---|
| Fastify | 5.12.9 | Servidor HTTP, registro modular de rutas, hooks, errores y pruebas de peticiones con inject. |
| Better Auth | 1.7.30 | Registro, verificación, recuperación y sesiones persistidas. La autorización de negocio se comprueba también en los casos de uso y por registro. |
| @node-rs/argon2 | 2.2.2 | Hash y verificación de contraseñas con Argon2id. No guarda contraseñas reversibles. |
| Zod | 4.6.7 | Esquemas de entrada/salida, DTO y validaciones compartidas. |
| pg | 8.23.1 | Pool y consultas PostgreSQL parametrizadas; transacciones y bloqueos en repositorios. |
| Kysely | 0.29.9 | Dialecto PostgreSQL usado por la integración de identidad; el negocio utiliza repositorios SQL explícitos. |
| Nodemailer | 10.6.6 | Transporte SMTP configurable. En desarrollo se captura correo en archivos privados y no se envía externamente. |
| Sharp | 0.35.6 | Validación/normalización de imágenes, tamaños y metadatos. |

Las sesiones se mantienen en PostgreSQL y se entregan mediante cookies HttpOnly. Roles y estado de la cuenta se verifican en servidor; ocultar un botón no concede ni revoca permisos. El registro público crea propietarios, no personal. Invitaciones verificadas y bootstrap local controlan las altas administrativas. La política ordinaria de registro/recuperación exige contraseñas de al menos 15 caracteres; las credenciales cortas solicitadas para la demostración se aprovisionan únicamente en una base aislada y no cambian esa política.

Las fotos de mascotas y resultados clínicos privados se guardan como `bytea` en PostgreSQL, con autorización de descarga. No se publican como recursos estáticos del sitio. Las notas internas se separan de las secciones publicadas explícitamente para el propietario. Argon2 y Sharp usan componentes nativos de Node: no se debe asumir que el paquete API funciona sin adaptación dentro de un Worker de Cloudflare.

## Datos e integridad

Hay catorce migraciones SQL versionadas; cada una se registra con SHA-256 y no se modifica después de aplicarla. Un lock impide carreras entre migradores. Las operaciones de negocio combinan permisos, idempotencia, transacciones y restricciones DB para evitar reservas, consumos o pagos duplicados.

Receta, consumo y venta son registros distintos: prescribir no descuenta existencias. Inventario admite tres decimales y FEFO; los pagos usan NIO con dos decimales. La historia se conserva mediante versiones, auditoría, desactivaciones y anulaciones autorizadas. Las fechas de negocio se interpretan en `America/Managua` y los instantes se intercambian como ISO. Estos comportamientos pertenecen a la aplicación; PostgreSQL no los decide automáticamente.

`pg_dump` custom, `pg_restore` transaccional y manifiesto SHA-256 preparan la recuperación lógica. La restauración operativa solo crea destinos nuevos. El simulacro verificó registros/binarios, checksums, restricciones y arranque de API contra el destino; no equivale a recuperación remota/PITR ni alta disponibilidad. Procedimiento en [OPERATIONS](OPERATIONS.md).

## Calidad y herramientas

| Herramienta | Versión instalada | Uso |
|---|---|---|
| ESLint | 9.39.5 | Reglas de código y revisión estática. |
| Prettier | 3.10.2 | Formato consistente. |
| TypeScript tsc | 5.9.3 | Comprobación de tipos y compilación. |
| Node test runner + tsx | Dependencias fijadas en lockfile | Pruebas de contratos/API con PostgreSQL aislado. |
| Playwright | 1.66.0 | Flujos de navegador, permisos, errores y responsive con Chrome instalado. |
| axe-core/Playwright | 4.14.1 | Detección automática de problemas de accesibilidad en superficies seleccionadas. |

Comandos: `npm.cmd run check` ejecuta lint, tipos, pruebas y build; `npm.cmd run format:check` revisa formato; `npm.cmd run test:e2e` ejecuta navegador. Desarrollo y pruebas utilizan bases y secretos separados. Los resultados históricos de 125 pruebas contratos/API y 58 casos Chrome se documentan con sus repeticiones/incidencias en [TESTING](TESTING.md); no deben presentarse como pruebas nuevas de cada despliegue ni como certificación de seguridad o WCAG.

## Alojamiento y límites del prototipo

Cloudflare Workers con Static Assets puede servir el frontend compilado y el fallback de rutas SPA. Un Worker de entrada puede reservar `/api/*` para un servidor remoto; sin ese servidor responde indisponibilidad, no éxito simulado. No se publica el repositorio, los `.env`, buzones, respaldos ni PostgreSQL.

El sistema local conserva Fastify/PostgreSQL. Para alojarlo permanentemente se necesita un servidor Node/contenedor y PostgreSQL persistente. Cloudflare Containers requiere habilitación y plan correspondiente; su disco es efímero por defecto, por lo que no basta para instalar una base de datos con garantías de persistencia. No se contrataron servicios ni se cambió PostgreSQL por D1. El alcance actualizado y estado real están en [CLOUDFLARE](CLOUDFLARE.md).

No se implementan pagos en línea, facturación fiscal, diagnósticos automáticos, MFA/SSO ni la calculadora clínica V05. No se afirma disponibilidad productiva por compilar. SMTP externo, datos institucionales, carga, pentest, otros navegadores y retención requieren validación posterior.

## Documentación oficial y fuentes del proyecto

Consultadas el 15/12/2026. Las fuentes explican las tecnologías; la evidencia de las versiones y funciones realmente utilizadas son `package-lock.json`, el código y los registros de pruebas de este repositorio.

- [React](https://react.dev/learn), [TypeScript](https://www.typescriptlang.org/docs/) y [Vite](https://vite.dev/guide/).
- [Fastify](https://fastify.dev/docs/latest/), [PostgreSQL 18](https://www.postgresql.org/docs/18/), [Better Auth](https://better-auth.com/docs/introduction) y [Zod](https://zod.dev/).
- [Playwright](https://playwright.dev/docs/intro), [Cloudflare Containers: persistencia](https://developers.cloudflare.com/containers/faq/) y [Cloudflare Containers: precios](https://developers.cloudflare.com/containers/platform/pricing/).
- Proyecto: [arquitectura](ARCHITECTURE.md), [modelo de datos](DATA_MODEL.md), [decisiones](DECISIONS.md), [guía operativa](OPERATIONS.md) y [limitaciones](KNOWN_ISSUES.md).
