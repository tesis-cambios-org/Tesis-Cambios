# Fase 3 — Autenticación y permisos

12/12/2026. Continuación «siguinete fase» después de entregar fase 2. Alcance: identidad y acceso; fase 4 pendiente. No se publicaron servicios ni se enviaron mensajes externos.

## Funcionalidad entregada

- `/registro`: nombres, apellidos, correo, teléfono, nacimiento, contraseña/confirmación y aceptación versionada de condiciones académicas. Validación compartida en cliente/API; solo crea propietarios.
- `/verificar-correo`: confirmación explícita, caducidad de 30 minutos, consumo único transaccional y reenvío. Confirmar invalida los demás enlaces de esa cuenta. No inicia sesión automáticamente.
- `/acceso`: credenciales de una cuenta activa/verificada; redirección al espacio de su rol. Mensajes de validación y recuperación de fallos sin borrar los campos.
- `/recuperar-contrasena` y `/restablecer-contrasena`: respuesta pública uniforme, enlace de 30 minutos, contraseña nueva e invalidación de sesiones anteriores.
- `/seguridad`: sesiones propias, identificación orientativa del dispositivo, expiración, cierre de otro dispositivo y salida de la sesión actual. No devuelve tokens.
- `/propietario`, `/veterinario`, `/caja`, `/administracion`: entradas mínimas autenticadas; cliente y servidor comprueban el rol. El propietario conserva cabecera/portal público; el personal dispone de sidebar responsive. Sus módulos aún no están implementados.
- Condiciones y privacidad claramente provisionales para el prototipo, sin presentarlas como políticas institucionales aprobadas.

## Persistencia y límites de acceso

Better Auth 1.7.30, adaptador PostgreSQL/Kysely y Argon2id (64 MiB, tres pasadas, paralelismo 1). Contraseñas de 15–128 caracteres; no se guardan en texto claro. Sesiones con vencimiento inicial de ocho horas y lectura de DB en cada comprobación; sin caché de identidad en cookie. El portal usa cookie de sesión y no ofrece «Recordarme». Las cookies son HttpOnly/SameSite=Lax, con Secure bajo HTTPS en producción. Ninguna credencial se almacena en localStorage/sessionStorage.

La API expone solo los flujos autorizados mediante una lista de rutas; no publica actualización libre de usuario, borrado de cuenta ni verificación nativa GET. La verificación usa un registro propio de hashes y bloqueo por cuenta para consumir una sola vez incluso con solicitudes simultáneas. Los enlaces llegan como fragmento, se retiran de la URL conservando el estado del router y solo se envían al servidor al confirmar.

Cuatro roles exactos en contrato y CHECK PostgreSQL. Registro público no acepta rol, activación ni verificación. Administración no hereda acceso a otros portales. La gestión de sesiones limita cada consulta/borrado al usuario autenticado. Cambiar rol, correo o activación, o retirar verificación, revoca sesiones mediante trigger y deja auditoría. React comprueba el permiso, pero la autorización efectiva reside en la API.

Las mutaciones exigen origen exacto y cabecera propia. Límites por IP persistidos: inicio 8/min, registro 5/min, recuperación/reenvío 3/min; presupuesto atómico adicional de 40/min por ruta/IP. La IP procede de Fastify y se sobrescribe antes de llamar al motor de identidad. Las respuestas API llevan `Cache-Control: no-store`; errores normalizados no exponen secretos. Los límites de producción detrás de proxy requerirán configurar su frontera de confianza explícitamente.

Auditoría mínima de registro, verificación, creación/revocación de sesión, restablecimiento y cambios de acceso. No se creó esquema clínico/comercial ni permisos ficticios sobre futuros registros.

## Entorno local reproducible

```powershell
npm.cmd ci --cache .npm-cache
npm.cmd run setup:local
npm.cmd run dev
```

`setup:local` utiliza PostgreSQL 18 instalado en Windows. Crea un clúster separado en `%LOCALAPPDATA%\ElFlaco\postgres-18\data`, escucha solo en 127.0.0.1:55432 y conserva credenciales aleatorias fuera del workspace. No modifica el servicio existente de 5432. Datos fuera de OneDrive. Usuarios de aplicación sin superusuario/creación de roles o bases; desarrollo y prueba tienen bases, roles, secretos y prefijos de cookie distintos.

Genera `apps/api/.env` y `.env.test` solo si faltan y aplica migraciones versionadas con checksum y bloqueo. Para otra instalación, definir `PG_BIN`; para otro servidor, configurar manualmente URL y secreto, sin ejecutar el bootstrap local:

```powershell
npm.cmd run build -w @el-flaco/contracts
npm.cmd run db:migrate -w @el-flaco/api
npm.cmd run db:migrate -w @el-flaco/api -- --test
```

La base de pruebas debe terminar en `_test`. Nunca apuntar pruebas a datos reales. Playwright limpia límites de intentos solo en esa base y retira sus usuarios ficticios; no ejecutar sus casos junto con las pruebas API.

`npm.cmd run db:local` inicia el clúster persistente; `npm.cmd run db:local -- --stop` lo detiene sin borrar datos. Los servidores de pruebas 3101/4173 se cierran automáticamente; el desarrollo 3001/5173 se conserva.

## Correo de desarrollo

`MAIL_TRANSPORT=file` guarda mensajes JSON con enlaces en `.local/mail`; `.local/test-mail` corresponde a QA. No hay endpoint HTTP de buzón ni envío externo. Usar exclusivamente correos/datos ficticios:

```powershell
npm.cmd run mail:read -w @el-flaco/api -- --email correo-de-prueba@example.test
```

Abrir el enlace impreso y confirmar antes de iniciar sesión. El buzón y los archivos de entorno están ignorados y fuera de `dist`. Las cuentas de personal solo se crean como fixtures aislados de QA; no se entrega cuenta maestra ni contraseña por defecto.

SMTP está preparado con Nodemailer y TLS, pero no se configuró ni comprobó entrega externa. Producción exige SMTP, HTTPS, DB/secreto y una versión de políticas distinta de la académica. Retención, copias/restauración, dominio/remitente, políticas institucionales y despliegue requieren su validación posterior. No afirmar preparación para producción por superar estas pruebas.

## Verificación

Resultados ejecutados, capturas, incidencias intermedias y límites en [TESTING](TESTING.md). La compilación por sí sola no certifica permisos, seguridad ni accesibilidad. La evidencia usa Chrome y datos ficticios; no sustituye una auditoría de seguridad independiente.

Referencias técnicas primarias: [integración Better Auth](https://www.better-auth.com/docs/integrations/fastify), [correo/contraseña](https://www.better-auth.com/docs/authentication/email-password), [sesiones](https://www.better-auth.com/docs/concepts/session-management), [cookies](https://www.better-auth.com/docs/concepts/cookies), [límites de intentos](https://www.better-auth.com/docs/concepts/rate-limit) y [restricciones PostgreSQL](https://www.postgresql.org/docs/current/ddl-constraints.html). La configuración y las comprobaciones de esta entrega se reflejan en el código y en TESTING.
