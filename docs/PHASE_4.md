# Fase 4 — Portal del propietario

Autorizada por «Siguiente fase», después de entregar fase 3. Alcance: perfil, mascotas y superficies de lectura del propietario. No iniciar fase 5 ni publicar.

## Contrato de dirección

Modo Operate: una persona consulta y actualiza sus animales desde teléfono o escritorio, con lectura clara y acciones directas. Se heredan DM Sans, Lucide, fondo cálido, carbón y naranja de acción; navegación superior y banner compartido, sin sidebar administrativa. La primera vista presenta bienvenida, mascotas y próximos pasos reales. Registrar → perfil individual → fotografía → edición/desactivación es el recorrido principal. Formularios agrupados por identificación, edad y antecedentes declarados; medidas y documentos clínicos permanecen de solo lectura. No se inventan consultas, vacunas, recetas, exámenes, citas ni pagos para llenar el espacio. Notificaciones de cambios de perfil/mascotas se generan en transacciones reales; los avisos clínicos se integrarán en sus fases.

Fotografía opcional tras registrar la mascota: JPEG/PNG/WebP de hasta 5 MiB, normalizada a WebP y guardada en PostgreSQL, con acceso privado por dueño. Ningún archivo se sirve públicamente. Fecha de nacimiento o edad aproximada en meses, fechada al declararla; no convertir estimaciones en fechas exactas. Actualizaciones con versión para evitar sobrescribir cambios de otra pestaña. Desactivación reversible, auditada, sin borrado. Correo de cuenta permanece verificado y no editable desde este formulario; cambiarlo requiere un flujo de identidad/verificación específico.

La fuente funcional es el DOCX, §3 y autenticación/perfil de §2. Referencias visuales C01/C02/C03/C05/C28/C29 se consultan como composición, sin copiar páginas ni sus datos de demostración.

## Funciones y rutas

- `/propietario`: mascotas activas/desactivadas y avisos sin leer obtenidos de DB; accesos a registro, perfil, notificaciones, citas y pagos. No muestra indicadores clínicos inventados.
- `/propietario/mascotas`: búsqueda por nombre, especie, estado y paginación de 12; selección conservada en URL.
- `/propietario/mascotas/nueva`, `/:id`, `/:id/editar`: registro, lectura y edición de nombre, especie/otra especie, raza, sexo, nacimiento o edad aproximada, color, marcas, alergias declaradas, esterilización y observaciones. Fotografía opcional añadida desde el perfil tras registrar.
- Desactivación/reactivación confirmada mediante diálogo. El perfil desactivado sigue consultable; editar datos/foto requiere reactivarlo. No existe DELETE de mascota ni edición de mediciones/expediente desde propietario.
- `/propietario/perfil`: nombres, apellidos, teléfono y nacimiento; correo verificado de solo lectura y enlaces de seguridad/recuperación.
- `/propietario/notificaciones`: avisos reales producidos al guardar perfil/mascota/foto o cambiar estado; filtro sin leer, lectura individual/todas y paginación. No son confirmaciones clínicas ni correo externo.
- `/propietario/mascotas/:id/registros/history|vaccines|prescriptions|exams`, `/propietario/citas`, `/propietario/pagos`: superficies de lectura autorizadas con estado pendiente explícito. Aún no hay productores de agenda, clínica o caja. Las valoraciones elegibles dependen de consultas completadas; no se habilitan sin ellas.

## Persistencia, permisos y consistencia

Migración `004_owner_portal.sql`: `owner_pet`, `owner_notification`, `owner_audit` y versión del perfil en `auth_user`. No se alteran migraciones aplicadas de fase 3. FK de dueño con RESTRICT, CHECK de especie/sexo/edad, índices por dueño/estado/fecha y solicitudes de registro únicas por dueño+clave idempotente. Un reintento simultáneo conserva un registro, una auditoría y una notificación; una clave reutilizada con otro contenido devuelve conflicto.

API bajo `/api/v1/owner`. Guardas de cuenta activa/verificada, rol propietario, origen/cabecera y presupuesto de mutaciones. Todas las consultas, actualizaciones, fotografías y notificaciones se limitan al dueño autenticado. Los registros ajenos/desconocidos devuelven el mismo 404. Las transacciones revalidan el permiso y bloquean la cuenta/registro; las versiones rechazan sobrescrituras concurrentes con 409. Los eventos de auditoría/notificación se confirman junto con el cambio. No hay envío externo de mensajes.

Fotos procesadas con Sharp en servidor: se verifica decodificación y correspondencia MIME, se rechazan formatos activos/animados, entradas de más de 5 MiB o 16 millones de píxeles; se orienta, limita a 1024×1024 y convierte a WebP sin metadatos. Máximo de salida 1 MiB. Almacenamiento bytea privado; GET exige dueño/sesión y responde `image/webp`, `no-store`, `nosniff`. Ninguna foto entra en `public` o en el bundle. Datos/fotos no se persisten en almacenamiento del navegador; solo la selección temporal del archivo usa memoria y object URL, que se libera.

Presentación separada de `services/owner`, contratos Zod compartidos, API, repositorio y caso de procesamiento de imagen. Rutas del propietario cargadas de forma diferida. Al cambiar de identidad se remonta el contenido privado para no conservar datos de otra cuenta en pantalla.

## Instalación y límites

`npm.cmd run setup:local` aplica ahora cuatro migraciones a dev y `_test`; en una instalación existente ejecutar `db:migrate` y `db:migrate -- --test` según README. No se crean cuentas/mascotas demo de desarrollo automáticamente. Usar únicamente datos y fotografías ficticias. Las pruebas crean y retiran sus propios fixtures en `_test`, con orden de limpieza de auditoría/notificaciones/mascotas antes de cuenta.

Correo de cuenta no editable: cambiarlo requiere reverificación, revocación y políticas específicas; el formulario no elude esas comprobaciones. Fotos pequeñas en PostgreSQL simplifican acceso privado y atomicidad para el prototipo, pero volumen, respaldo/restauración, cuotas y eventual almacenamiento externo requieren validación antes de producción. No se comprobó SMTP, lectores de pantalla, carga ni otros navegadores.

Antes de fase 5 se debe definir cómo tratar citas pendientes/futuras al desactivar una mascota; no cancelar ni borrar citas automáticamente. Antes de fase 6 se agregan publicación y permisos por documento/paciente, sustituyendo las respuestas `pending_module`. En fase 9 se conectan comprobantes internos propios, sin pagos en línea ni factura fiscal.

Resultados ejecutados y evidencia final: [TESTING](TESTING.md). No confundir el estado vacío de un módulo pendiente con un historial real sin atenciones.
