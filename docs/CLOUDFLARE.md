# Prototipo de pruebas en Cloudflare

Solicitud del 15/12/2026 posterior a las fases 0–12: documentar tecnologías, preparar cuentas especificadas y publicar el prototipo en Cloudflare. El usuario eligió URL permanente; al confirmar que no dispone de alojamiento remoto de API/PostgreSQL indicó «de momento solo súbelo como prototipo de pruebas». Se publica la interfaz, sin contratar servicios ni cambiar el stack. No se presenta un túnel dependiente del equipo como despliegue permanente.

## Alcance exacto

La interfaz compilada se sirve con Workers Static Assets, fallback SPA y un Worker que reserva `/api` y `/api/*`. No se publica el código fuente, documentación privada, `.env`, credenciales, correo capturado, base de datos ni respaldos. `/base/*` sigue siendo referencia de diseño; no constituye una sesión de un rol.

Sin `API_ORIGIN`, toda petición API devuelve 503, código `DEMO_BACKEND_UNAVAILABLE`, un mensaje que explica que la API no está conectada y `Cache-Control: no-store`. No se inventan sesiones, citas, movimientos ni pagos. La publicación permite revisar páginas y formularios; **las cuentas y operaciones con persistencia funcionan únicamente en la demostración local separada** hasta contratar/configurar el backend remoto.

El usuario autorizó publicación del prototipo, no un cambio de suscripción. Comprobación de acceso: la sesión cifrada de Wrangler permite Workers/Pages; consulta de Containers devuelve 403 y no hay Hyperdrive configurado. No se ampliaron permisos ni activaron planes de pago. Los [contenedores](https://developers.cloudflare.com/containers/get-started/) requieren infraestructura/configuración adicional; su [disco es efímero por defecto](https://developers.cloudflare.com/containers/faq/). PostgreSQL persistente requiere alojamiento adecuado. No se cambia por D1 ni se afirma que subir React aloja Fastify.

## Publicación

Publicado: **https://el-flaco-prototipo.motopro-restaurado.workers.dev**. Versión actual del Worker: `1879f4a2-fce6-4b56-8afe-e43c4f9ba679`, que añade la descarga Word. No se configuró API_ORIGIN; la ausencia de backend es explícita. Primera publicación seguida de una corrección del contrato de error (`requestId`) para que la interfaz reconozca el mensaje de indisponibilidad.

Por petición posterior del usuario de un enlace que abra en el navegador, [descarga pública del Word de tecnologías](https://el-flaco-prototipo.motopro-restaurado.workers.dev/documentos/tecnologias-el-flaco.docx). Solo ese documento técnico revisado se publica bajo `/documentos/`; no se comparte el directorio docs ni las fuentes originales. Contenido escaneado contra valores privados de entornos dev/test/demo antes de subirlo. Cabeceras MIME Word, attachment y nosniff; descarga verificada 200 y SHA-256 igual al archivo local corregido. El documento se conserva en public para siguientes compilaciones.

Comprobación final: cuatro cuentas locales, 16 comprobaciones de rol, cuatro pruebas del Worker y 35 combinaciones de páginas/anchuras públicas. Repetición de los cuatro paneles locales tras carga diferida aprobada. [Evidencias y límites](evidence/cloudflare-prototype/README.md).

Configuración: [wrangler.prototype.jsonc](../wrangler.prototype.jsonc). Entrada: [Worker](../deployment/cloudflare/worker.mjs). Nombre `el-flaco-prototipo`, sin modificar otros Workers ni dominios. CLI Wrangler 4.157.0 existente, sin agregar dependencias npm al proyecto. El nombre se comprobó libre antes de la primera publicación. Se ejecutó dry-run y se escanearon los 72 archivos originales del build, sin entornos, dumps ni valores privados de dev/test/demo. El manifiesto del cargador puede contar archivos auxiliares generados por Wrangler; no se confunde con el inventario fuente del build.

```powershell
npm.cmd run build
wrangler deploy --config wrangler.prototype.jsonc --dry-run
wrangler deploy --config wrangler.prototype.jsonc
```

En este equipo se usa la CLI ya instalada en la caché npm mediante su ejecutable Node, porque no hay comando global. En otro equipo instalar/autenticar Wrangler con la cuenta elegida. No copiar tokens a código o variables VITE. La URL y verificación final se registran al cerrar el trabajo en PROGRESS/TESTING. No se habilita un dominio institucional.

Para conectar una API futura, configurar `API_ORIGIN` como origen HTTPS sin ruta, usuario o contraseña, y `PUBLIC_ORIGIN` de Fastify con el origen público exacto. El proxy conserva método/cuerpo/cookies/estado y quita cabeceras IP que podría enviar el cliente; no sigue redirecciones de API automáticamente y fuerza no-store. Configuración inválida devuelve 503; fallo de upstream, 502. Aún se deben validar cookies Secure, proxy confiable, límites por IP, SMTP, PostgreSQL y pruebas completas con esa infraestructura. No se ha conectado ni probado un backend remoto.

## Cuentas locales solicitadas

| Perfil | Correo | Rol técnico |
|---|---|---|
| Cliente | carlos@elflaco.ni | owner |
| Veterinaria | elena@elflaco.ni | veterinarian |
| Administradora | maria@elflaco.ni | administrator |
| Caja | caja@elflaco.ni | cashier |

Contraseña de demostración: la suministrada por el usuario, conservada solo en `.local/demo-accounts.env` ignorado. No se incrusta en frontend/Worker/documentos públicos. No son cuentas institucionales verificadas mediante envío real de correo: la verificación del prototipo se realiza con el mensaje capturado localmente.

Base y rol separados `el_flaco_demo`/`el_flaco_demo_app`, puerto local 55432; no se importan datos de dev/test. API 3002, web 5180, buzón privado `.local/prototype/mail`. Alta mediante registro y verificación reales capturadas; María usa bootstrap inicial y personal usa invitación/aceptación. La asignación de la contraseña corta pedida es un aprovisionamiento exclusivo de esa base marcada como demo, con hash Argon2id/auditoría; registro y recuperación ordinarios mantienen mínimo 15 caracteres. No se cambia la política global ni se reasignan cuentas con historia.

```powershell
npm.cmd run build
npm.cmd run demo:prepare -- --accounts-env .local/demo-accounts.env
npm.cmd run demo:start
```

Abrir **http://127.0.0.1:5180/acceso**. El archivo privado debe declarar `DEMO_PASSWORD` con el valor elegido explícitamente; no hay contraseña predeterminada dentro del script. En este equipo ya está preparado. Cerrar con Ctrl+C. Repetir preparación verifica las cuentas existentes y sus permisos sin restablecer contraseñas, borrar historia o duplicar personal; si detecta estado incompatible se detiene para revisión. No usar este aprovisionamiento en una base institucional. Los datos de negocio empiezan vacíos; la administradora puede completar catálogos y habilitar expresamente la agenda de Elena.

Ver [tecnologías](TECHNOLOGIES.md), [guía de uso](USER_GUIDE.md) y [procedimiento de operación](OPERATIONS.md).
