# Arquitectura aprobada — alternativa A

## Entrega actual — fases 0–12

Estado al 15/12/2026: PostgreSQL conectado y catorce migraciones versionadas, módulos completos dentro del alcance académico. Los apartados de alternativas/fases iniciales siguientes se conservan como historial; sus pendientes se resuelven según las fases posteriores. No se cambió el stack. Instalación, entornos, estructura compilada y recuperación en [OPERATIONS.md](OPERATIONS.md); uso por rol en [USER_GUIDE.md](USER_GUIDE.md).

| Capa / módulo | Responsabilidad implementada |
|---|---|
| React/Vite | Portal público/propietario con navegación superior; paneles operativos con sidebar. Servicios HTTP tipados y rutas protegidas; referencias `/base/*` explícitas. |
| Contratos | Esquemas Zod/DTO compartidos; no incluyen acceso a DB ni secretos. |
| Identidad | Better Auth, Argon2id, verificación/recuperación, cookies HttpOnly, sesiones persistidas y roles/estado comprobados en servidor. |
| Propietario/agenda | Perfil/mascotas, documentos publicados, notificaciones; bloques y reservas con restricciones DB, propuestas/expiración y outbox transaccional. |
| Clínica | Asignación por médico y registro, consultas/versiones inmutables, publicación explícita por sección, recetas/resultados y consumo separado. |
| Administración/inventario | Personal/catálogos/auditoría; lotes, FEFO, cantidades decimales, movimientos/ajustes/reversión y confirmación idempotente de consumo. |
| Caja | Caja por cajero, cotización, venta/pago/stock atómicos, comprobantes propios, anulación administrativa y reversión de pago. |
| Supervisión | Valoraciones moderadas, quejas privadas, textos con borrador/publicación y reportes agregados sin notas clínicas individuales. |
| Persistencia | Pool PostgreSQL, consultas parametrizadas, transacciones y locks; fotos/resultados `bytea` en DB. Migraciones con checksum y lock de ejecución. |
| Operación | Mantenimiento/outbox cada 30 s dentro del proceso API; SMTP configurable, captura local predeterminada. Respaldo lógico y restauración en base nueva; sin servicio externo contratado. |

Flujo de una escritura: componente → servicio HTTP/contrato → ruta autenticada → caso de uso/permiso por registro → repositorio/transacción/restricción → respuesta DTO. El frontend no concede permisos ni confirma stock por sí mismo. Receta, consumo y venta son registros distintos. Los datos clínicos y credenciales no se persisten en almacenamiento del navegador.

Despliegue previsto: navegador HTTPS → servidor estático con fallback SPA y proxy `/api` → una instancia Fastify → PostgreSQL privado; SMTP externo pendiente de autorización/validación. La UI compilada no contiene datos privados ni los secretos API. No hay despliegue productivo ni alta disponibilidad implementada.

Alternativa A aprobada por el usuario el 12/12/2026. Se implementa la base con React/TypeScript/Vite, Fastify/TypeScript y PostgreSQL como base de datos objetivo. No se contrataron servicios. El análisis de alternativas se conserva como justificación histórica.

## Alternativas concretas

| Alternativa | Ventajas para este proyecto | Coste o límite |
|---|---|---|
| A. React + TypeScript + Vite; API Node.js/TypeScript con Fastify; PostgreSQL | Un lenguaje, frontend y API desplegables independientemente, contratos compartidos, backend modular pequeño | Hay que implementar sesiones, correo, archivos y procesos diferidos; portal SPA necesita prerender para SEO completo |
| B. React + TypeScript + Vite; API Laravel; PostgreSQL | Backend con convenciones para autenticación, validación, colas, almacenamiento y correo | Dos lenguajes y herramientas; contratos entre PHP y TypeScript requieren generación o coordinación |

**Decisión aprobada: A.** No se utiliza Laravel ni se depende de un proveedor de nube. PostgreSQL todavía no está conectado y no hay migraciones de negocio en fase 1.

Estado actualizado en fase 5: PostgreSQL local conectado desde fase 3; seis migraciones aplicadas. Agenda agrega contratos compartidos, servicio cliente, presentación React, rutas Fastify autenticadas y repositorio transaccional. Las lecturas de disponibilidad no reservan; cada escritura vuelve a validar dentro de transacción y restricciones DB de bloques fijos. Outbox se confirma junto con el evento y se entrega después. Detalle, políticas y límites en PHASE_5.md. Consultas clínicas, caja y administración siguen en sus fases.

Vite documenta salida estática y separación de integración con backend ([despliegue](https://vite.dev/guide/static-deploy), [integración](https://vite.dev/guide/backend-integration)). Fastify ofrece validación/serialización por esquemas ([documentación oficial](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)). PostgreSQL permite restricciones de exclusión para conflictos entre filas ([constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)). La adecuación de esta combinación al proyecto es una valoración técnica propia; las versiones compatibles se fijarán al configurar fase 1.

## Estructura propuesta para A

```text
apps/
  web/
    public/assets/
    src/
      app/             # rutas, proveedores, errores y layouts
      components/ui/   # controles compartidos
      layouts/         # PublicLayout, OwnerLayout, OperationalLayout
      features/        # public, auth, owners, pets, appointments...
      services/        # cliente HTTP y adaptadores demo/API
      styles/          # tokens, reset y estilos globales
      lib/             # formatos y utilidades acotadas
  api/
    src/
      modules/         # rutas → aplicación → dominio → repositorios
      infrastructure/  # base de datos, correo, archivos y scheduler
      shared/          # errores, permisos y auditoría
    migrations/
    tests/
packages/
  contracts/           # DTO y esquemas intercambiables, sin secretos ni ORM
docs/
scripts/
```

Monorepo sencillo con workspaces npm; no requiere orquestador adicional. API como monolito modular, no microservicios. Un esquema PostgreSQL con límites de módulo. Los despliegues pueden ser independientes; en producción preferir un mismo origen con `/api` mediante proxy para simplificar cookies. Si se separan orígenes, definir CORS y cookies explícitamente.

## Responsabilidades y contratos

- UI: formularios, accesibilidad, navegación y presentación; nunca consulta directamente tablas.
- Servicios frontend: contratos de petición/respuesta y adaptadores demo/API intercambiables. Datos demo centralizados, identificados y solo ficticios. La fase 1 no simulará login o cobros exitosos.
- Aplicación API: casos de uso, autorización por acción y registro, transacciones e idempotencia.
- Dominio: invariantes y transiciones. Esquemas de transporte compartidos no sustituyen reglas de negocio.
- Persistencia: repositorios, migraciones, restricciones e índices. Elección de acceso SQL/ORM posterior; no convertir los modelos internos en DTO públicos.
- Errores: código estable, mensaje claro, errores por campo, identificador de correlación; sin trazas/secretos al cliente. Códigos HTTP coherentes: 401/403/404/409/422/429.
- Listas paginadas; filtros validados; fechas ISO en API, almacenamiento de instantes en UTC y horarios de negocio America/Managua; presentación es-NI/NIO.
- Propuesta de API versionada `/api/v1`; contratos separados para propietario, veterinario y caja para evitar filtrar datos clínicos.

## Seguridad e infraestructura previstas

Sesiones de servidor con cookie HttpOnly/Secure y política SameSite adecuada, expiración/revocación, protección CSRF cuando aplique y contraseñas con hash resistente. Tokens de verificación/recuperación de uso único y caducidad; límites de intentos y respuestas de recuperación uniformes. Registro público solo propietario; personal por administración. No guardar credenciales en localStorage.

Adjuntos privados, validación de tipo/tamaño y autorización de descarga; enlaces temporales cuando corresponda. Auditoría de transiciones, correcciones, cambios de precio, ajustes y anulaciones. Notificaciones mediante eventos persistidos/outbox y reintentos; servidor de correo de desarrollo hasta elegir infraestructura de correo real. Expiraciones y recordatorios requieren tareas programadas; no confiar en temporizadores del navegador.

Se crearon `.env.example` en ambos workspaces. Frontend: `VITE_API_BASE_URL`, `VITE_DATA_SOURCE` y `API_PROXY_TARGET` (solo proxy del servidor Vite). API: `HOST`, `PORT`, `NODE_ENV`, `LOG_LEVEL`, DB, secreto Better Auth, origen, correo y versión de políticas, validados al iniciar. Los secretos reales solo existen en entornos locales ignorados; únicamente variables públicas `VITE_*` llegan al bundle. Archivos clínicos privados pertenecen a fases posteriores.

## Integridad crítica

Transacción para reserva con protección de solapamiento de médico y mascota. PostgreSQL: restricción de exclusión sobre rangos activos o estrategia equivalente validada; no basta consultar disponibilidad antes de insertar. Expiración de reservas se materializa en estado para liberar la protección, con bloqueo y validación transaccional al reservar.

Transacción para venta/pago/salida de lotes: bloquear existencias, validar fechas, conservar precios históricos, clave idempotente, unicidad del cobro de cada prestación y de cada movimiento efectivo. Reversión autorizada conserva la operación original. Movimientos de consumo clínico se identifican por evento único. La entrega posterior a una venta ya descontada no genera otra salida.

## Alcance de fase 1 aprobado

Configurar workspaces, TypeScript estricto, lint/formato, build y comprobaciones; tokens, recursos locales, componentes y tres layouts; rutas base con estados reales de pendiente/404/error, navegación y adaptadores/contratos. API mínima de salud y estructura sin implementar módulos completos. Ejemplos de entorno, gitignore y documentación de ejecución. Verificar en navegador y siete anchuras. Detenerse y entregar estado antes de fase 2.

Implementación detallada en PHASE_1.md y resultados reales en TESTING.md. Los previews `/base/*` no usan autenticación ficticia; las rutas privadas definitivas permanecen indisponibles hasta sus fases. La API aplica errores y configuración, pero aún no implementa autorización de negocio ni transacciones PostgreSQL.

## Evolución en fase 3

PostgreSQL conectado mediante `pg`/Kysely para Better Auth autoalojado. Migraciones de identidad versionadas con checksum; repositorio propio para verificación de un solo uso, auditoría y presupuesto atómico de solicitudes. Wrapper Fastify expone solo rutas/campos aprobados y DTO mínimos. El frontend usa `services/auth` y un proveedor de estado que consulta sesión del servidor, sin persistir credenciales en navegador. Roles/activación cambian únicamente en servidor; trigger revoca sesiones. Detalle en PHASE_3.md. Aún no hay autorización ni transacciones sobre módulos clínicos/comerciales inexistentes.

## Evolución en fase 4

Módulo `owner`: guardas de identidad/rol/CSRF, rutas y validación, repositorio PostgreSQL y caso de procesamiento de fotografías con Sharp. Cambios de perfil/mascotas, auditoría y notificaciones se confirman en una transacción. Bloqueos/versiones controlan actualizaciones; bloqueo por clave y restricción única controlan reintentos de registro. Fotos en bytea privado, sin directorio público. Frontend con rutas diferidas, componentes de presentación y `services/owner`; estado remoto solo en memoria, cancelación de peticiones y remonte al cambiar identidad. Los módulos futuros deben sustituir las lecturas `pending_module` con datos publicados y permisos propios.
