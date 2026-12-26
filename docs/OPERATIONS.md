# Instalación, recuperación y entrega

Entrega académica de fases 0–12. Una sucursal y cuatro roles; arquitectura A sin proveedor contratado. Preparar el despliegue no equivale a publicarlo: no se ha desplegado, enviado correo externo ni creado una cuenta institucional. [Límites](KNOWN_ISSUES.md), [decisiones](DECISIONS.md) y [evidencia de integración](PHASE_11.md).

## Instalar en otro equipo Windows

1. Instalar Node.js >=22.12, npm y PostgreSQL 18. Entorno verificado: Node 24.21.0, PostgreSQL 18 y Chrome local. Otros sistemas requieren configurar PostgreSQL manualmente; el instalador local usa PowerShell.
2. Copiar el código, `package-lock.json`, configuraciones, migraciones, recursos públicos y documentación. No copiar `node_modules`, `dist`, `.local`, `.npm-cache`, `.env*` reales ni el directorio AppData de PostgreSQL. Conservar `.env.example`. Las fuentes originales en `docs/sources` son referencias privadas; no forman parte del sitio ni del paquete público.
3. Desde la raíz ejecutar:

```powershell
npm.cmd ci --cache .npm-cache
npm.cmd run setup:local
npm.cmd run check
npm.cmd run dev
```

`PG_BIN` admite otro directorio de binarios PostgreSQL. `setup:local` genera secretos aleatorios y bases separadas `el_flaco_dev`/`el_flaco_test` en 55432; conserva entornos existentes. No usa el servicio 5432. Si un `.env` apunta a otro servidor, comprobarlo antes de migrar: las migraciones usan la conexión configurada. Los catorce SQL aplicados son inmutables y se comprueban por SHA-256; no ejecutar `--generate` para instalar.

Abrir `http://127.0.0.1:5173`; salud `http://127.0.0.1:3001/api/v1/health` debe indicar `database: ready`. Ctrl+C detiene web/API; PostgreSQL se detiene por separado con `npm.cmd run db:local -- --stop`, conservando datos. Tras interrupciones esperar recuperación, sin borrar el clúster. El archivo `%LOCALAPPDATA%\ElFlaco\postgres-18\credentials.json` es secreto de administración local: conservar en almacenamiento privado y no enviarlo junto al código.

## Entornos y compilación

| Ámbito | Variables / función |
|---|---|
| API | `HOST`, `PORT` (3001), `NODE_ENV`, `LOG_LEVEL`; en servicio usar valores explícitos |
| Identidad/DB | `DATABASE_URL`, `BETTER_AUTH_SECRET` aleatorio >=32 caracteres; separar dev/test/producción |
| Origen | `PUBLIC_ORIGIN`, origen exacto sin rutas; HTTPS en producción |
| Correo | `MAIL_TRANSPORT=file` local y `MAIL_OUTBOX_DIR`; producción `smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, y credenciales según proveedor |
| Política | `POLICY_VERSION`: local demostrativa; producción exige versión institucional validada, sin prefijo `prototipo-` |
| Agenda | `AGENDA_PENDING_HOURS`, `AGENDA_PROPOSAL_HOURS`, `AGENDA_HORIZON_DAYS`; límites en [ejemplo API](../apps/api/.env.example) |
| Web | `VITE_API_BASE_URL=/api/v1`, `VITE_DATA_SOURCE=api`, `VITE_PUBLIC_SITE_URL` para canonical/Open Graph cuando exista dominio; públicas e incorporadas al build |
| Proxy local | `API_PROXY_TARGET` en Vite; no configura el proxy de producción |
| Herramientas | `PG_BIN`; archivo explícito `--env` para respaldo/restauración |

Consultar los ejemplos [API](../apps/api/.env.example) y [web](../apps/web/.env.example). `PRIVATE_UPLOAD_DIR` aparece como reserva en el ejemplo y actualmente no se utiliza: fotografías y adjuntos clínicos residen en columnas `bytea` de PostgreSQL. No colocar secretos en `VITE_*`. En API, las variables del proceso prevalecen sobre `.env`; `NODE_ENV=test` elige `.env.test`. La herramienta de respaldo lee exclusivamente `DATABASE_URL` del archivo indicado y no hereda otra URL del proceso.

```powershell
npm.cmd run build
npm.cmd run start -w @el-flaco/api
```

Ejecutar API compilada en una terminal y `npm.cmd run preview -w @el-flaco/web` en otra para revisión local. `preview` no es servidor productivo. Resultados: `packages/contracts/dist`, `apps/api/dist`, `apps/web/dist`. La API compilada necesita dependencias npm, contratos compilados y `apps/api/migrations`; conservar estructura de workspaces. Para migración compilada: `node apps/api/dist/cli/migrate.js`; establecer entorno antes. La compilación no requiere credenciales DB; las pruebas de API sí requieren `_test` migrada. No ejecutar suites API/navegador simultáneamente ni compilar durante Playwright.

## Cuentas y datos de demostración

No existen contraseñas, veterinarios ni administrador predeterminados. Registro público → propietario → verificación por buzón local. Leer solo el correo ficticio elegido:

```powershell
npm.cmd run mail:read -w @el-flaco/api -- --email propietario@example.test
npm.cmd run admin:bootstrap -w @el-flaco/api -- --email administrador@example.test
```

La segunda cuenta debe estar registrada/verificada, sin mascotas/atenciones; bootstrap solo funciona en desarrollo y si nunca existe administrador, incluso inactivo. No se ha ejecutado para una cuenta del usuario. Elegir contraseñas propias; no guardarlas en documentación ni scripts. El administrador invita veterinario/cajero y completa catálogos, agenda y servicios. Veterinarios inician con agenda deshabilitada. Crear una mascota ficticia y completar reserva → confirmación → consulta/publicación → consumo separado → venta/cobro → comprobante → valoración/moderación. Revisar [manual funcional](USER_GUIDE.md).

Pruebas automatizadas crean cuentas/datos ficticios en `_test` y limpian sus IDs; no constituyen un catálogo institucional o un paquete de usuarios reutilizables. Para una demostración manual usar instalación local separada y correos `example.test`; no importar `_test` en una institución. Catálogo visual, retratos, textos, horarios y tarifas no confirmados conservan su etiqueta demostrativa. Publicar contenido exige acción expresa; administrar un catálogo no publica el portal automáticamente.

## Respaldar

La herramienta usa `pg_dump` custom y un manifiesto SHA-256; el respaldo incluye registros, auditoría, fotografías/resultados binarios y sesiones/tokens. Por ello es privado. No incluye roles del clúster, contraseñas externas, configuración de servicio, TLS ni archivos de correo capturado. Los binarios deben ser compatibles con PostgreSQL 18. [pg_dump 18](https://www.postgresql.org/docs/18/app-pgdump.html) y [pg_restore 18](https://www.postgresql.org/docs/18/app-pgrestore.html) documentan el formato y restauración transaccional.

Desde raíz, crear previamente solo el directorio padre `.local`. Elegir un nombre nuevo cada vez:

```powershell
npm.cmd run db:backup -- --env apps/api/.env --directory .local/respaldo-2026-12-15
```

Genera `database.dump` y `manifest.json`; rechaza un directorio existente. Si falla, conservarlo como incompleto y repetir con nombre nuevo; sin manifiesto válido no se restaura. No subir archivos al sitio, repositorio ni documentación. SHA-256 detecta alteraciones accidentales, no autentica un archivo frente a un atacante capaz de cambiar también el manifiesto. Restaurar únicamente archivos confiables.

Guardar copia cifrada fuera del equipo, controlar acceso/ACL de Windows (los modos POSIX no sustituyen ACL), documentar fecha y custodio. La herramienta usa contraseña en el entorno del proceso hijo, no en argumentos ni logs; ese entorno requiere la misma protección del usuario del sistema. No imprime errores SQL o salida de procesos que puedan contener datos privados. Revisar fallos en sesión privada del operador. Acepta `sslmode` y `sslrootcert` en la URL; otros parámetros se rechazan para no ignorar opciones silenciosamente.

## Restaurar sin reemplazar bases

Preparar fuera del código un archivo de entorno privado con `DATABASE_URL` de una conexión de mantenimiento autorizada: permiso `CREATEDB` y capacidad de asumir el rol destino. El rol de aplicación destino debe existir con LOGIN y sin SUPERUSER/CREATEDB/CREATEROLE; no usar la cuenta administrativa para servir la API. No escribir la URL en la línea de comandos. El instalador local guarda su cuenta de mantenimiento en AppData; no la copie a documentación.

```powershell
npm.cmd run db:restore-new -- --env .local/restauracion.env --directory .local/respaldo-2026-12-15 --database el_flaco_restore_revision_01 --owner el_flaco_dev_app
```

Solo admite nombres `el_flaco_restore_` seguidos de 1–40 caracteres `[a-z0-9_]`. Crea base nueva `template0`, revoca CONNECT de PUBLIC y restaura con el rol elegido, sin propietarios/ACL históricos, en una transacción. No usa `--clean`, no elimina bases, no reemplaza destinos existentes ni cambia `.env` de la aplicación. Si falla después de crear el destino, puede quedar una base vacía para revisión: no se elimina automáticamente. Corregir la causa y usar otro nombre; limpieza administrativa explícita del destino identificado, nunca de dev/test.

Antes de conectar una API al destino: comprobar las 14 migraciones/checksums, conteos/hashes de tablas, archivos binarios, integridad de relaciones y roles; luego revisar inicio de sesión, propietario, clínica, inventario y comprobante con datos ficticios. Conservar origen y respaldos. Un cambio de conexión debe ser una decisión operativa explícita; detener escrituras durante un corte real. No mezclar datos nuevos posteriores al respaldo con una recuperación antigua. Sesiones y tokens también se recuperan: antes de una recuperación productiva definir revocación y rotación de secretos; no arrancar una copia con SMTP real, porque el outbox puede reintentar entregas.

El simulacro local reproducible, después de `npm.cmd run build`, es `node scripts/verify-backup.mjs`. Solo admite el clúster propio 55432 y `el_flaco_test`, genera tres bases con sufijo aleatorio: clona datos ficticios, añade una sonda binaria/JSON/decimal, compara todas las filas/migraciones y comprueba restricciones y rechazos; prueba salud y acceso privado sin sesión con API compilada sobre el destino; instala/repite las 14 migraciones en una tercera base vacía, sin cuentas precargadas. Elimina únicamente las tres bases creadas tras éxito y conserva archivos privados bajo `.local/recovery-*`. No ejecutarlo simultáneamente con QA. No mide recuperación de un servidor remoto ni recuperación puntual (PITR).

Frecuencia, retención, RPO/RTO, cifrado externo, custodios y pruebas periódicas requieren decisión institucional; no se presentan plazos inventados como aprobados. La entrega prepara una recuperación lógica completa, no alta disponibilidad ni recuperación de todo el sistema operativo.

## Guía de despliegue pendiente de autorización

1. Confirmar proveedor, dominio, HTTPS, SMTP, textos/políticas institucionales, responsable de datos y retención. Validar alcance y accesos de producción. El bootstrap actual solo habilita administración local: falta acordar el aprovisionamiento inicial productivo; no modificar roles por SQL para eludirlo.
2. Instalar con lockfile y compilar en entorno controlado. Aprovisionar PostgreSQL 18 y rol de aplicación sin administración, red privada/TLS verificado; guardar secretos mediante el gestor del servicio. Separar totalmente pruebas y producción. Respaldar antes de migrar y comprobar checksums; no editar migraciones aplicadas.
3. Servir únicamente `apps/web/dist` con fallback a `index.html` para rutas SPA. En el mismo origen HTTPS, proxy `/api/` hacia Fastify, sin reescribir el prefijo. Rutas API deben conservar 401/403/404 y nunca devolver el HTML SPA. No servir raíz del repositorio, `.env`, `.local`, fuentes, backups ni directorios API. Cachear recursos con hash; no cachear respuestas privadas ni adjuntos.
4. Ejecutar API compilada bajo supervisor del proveedor, bind privado y `PORT` explícito. Configurar cookies seguras/origen y terminación TLS; no habilitar CORS abierto. La API actual no configura `trustProxy`: evaluar explícitamente IP real/límites tras el proxy y probar antes de habilitarlo. Mantener límites de carga y timeout coherentes con adjuntos de hasta 5 MiB.
5. Inicialmente una instancia API: mantenimiento/outbox corre cada 30 segundos en el proceso y reintenta; no hay trabajador independiente contratado. La concurrencia de negocio se protege en DB, pero escalado/terminación/reentrega SMTP y carga requieren validación específica. Supervisar salud DB, logs sin datos sensibles, errores, espacio en disco, outbox y expiraciones.
6. En staging privado validar SMTP con destinatarios controlados y aprobación expresa, registro/verificación/recuperación, sesión, permisos por registro, flujo completo y restauración. Comprobar Chrome y demás navegadores/dispositivos previstos, lector de pantalla, carga y seguridad. La validación local no acredita producción.
7. Aprobar corte y reversión: congelar escrituras, respaldo verificado, migraciones, artefactos compatibles, smoke test y comprobación de duplicados/outbox. Si el cambio falla, detener servicio y recuperar en destino nuevo; no revertir migraciones con borrados improvisados ni perder escrituras aceptadas. Publicar solo tras autorización específica.

No se ejecutó ninguno de estos pasos sobre un servicio externo. Pendientes productivos explícitos en [KNOWN_ISSUES](KNOWN_ISSUES.md).
