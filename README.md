# Clínica y Farmacia Veterinaria El Flaco

Prototipo académico para una clínica de una sucursal en Chinandega, Nicaragua.

**Actualización posterior a la entrega:** [prototipo público de pruebas](https://el-flaco-prototipo.motopro-restaurado.workers.dev) publicado en Cloudflare. Sirve la interfaz; aún no tiene API/PostgreSQL remotos. Las cuatro cuentas solicitadas funcionan en la demostración aislada de **http://127.0.0.1:5180/acceso**. [Alcance y ejecución](docs/CLOUDFLARE.md). Documentación de tecnologías en [Markdown](docs/TECHNOLOGIES.md) y [Word](docs/TECHNOLOGIES.docx). No se contrataron servicios ni se simulan accesos o cobros públicos.

**Fases 0–12 completadas al 15/12/2026 dentro del alcance académico.** Portal público demostrativo y módulos de identidad, propietario, citas, clínica, administración, inventario, caja y reportes integrados con PostgreSQL. Arquitectura A aprobada: React + TypeScript + Vite, API Fastify y contratos compartidos. Entrega: instalación limpia/build verificados, recuperación lógica probada y global final 125/125 contratos/API. Integración de fase 11: 58 casos Chrome cubiertos en varias ejecuciones, sin nueva regresión de navegador en fase 12. Ver [entrega/evidencia](docs/PHASE_12.md), [instalación/recuperación/despliegue](docs/OPERATIONS.md), [guía por rol](docs/USER_GUIDE.md), [datos de demostración](docs/DEMO_SCENARIO.md) y [PROGRESS](docs/PROGRESS.md). Esa entrega se cerró sin publicación; el prototipo público posterior se describe arriba. Producción sigue requiriendo validación/autorización específica.

## Ejecutar localmente

Requisitos: Node.js 22.12 o superior, npm, PostgreSQL 18 y acceso al registro npm durante la instalación. En este equipo se utiliza Node 24.21.0. En PowerShell usar `npm.cmd` si la política del sistema bloquea `npm.ps1`.

```powershell
npm.cmd ci --cache .npm-cache
npm.cmd run setup:local
npm.cmd run dev
```

Frontend: **http://127.0.0.1:5173**. Acceso: **http://127.0.0.1:5173/acceso**. API: **http://127.0.0.1:3001/api/v1/health**. Base visual: **http://127.0.0.1:5173/base**. Detener web/API con Ctrl+C.

`setup:local` prepara un clúster independiente en `%LOCALAPPDATA%\ElFlaco\postgres-18`, puerto 55432, con bases y usuarios separados para desarrollo/pruebas; genera secretos aleatorios en `.env`/`.env.test` y aplica catorce migraciones a cada base. Preserva entornos existentes y no modifica el servicio PostgreSQL de 5432. Busca binarios en `C:\Program Files\PostgreSQL\18\bin`; `PG_BIN` permite otra instalación. `npm.cmd run db:local` vuelve a iniciarlo y `npm.cmd run db:local -- --stop` lo detiene conservando datos. Tras una interrupción, la recuperación del clúster puede tardar hasta varios minutos; no recrear el directorio de datos.

Para PostgreSQL externo, configurar [apps/api/.env.example](apps/api/.env.example) y una base independiente terminada en `_test` en `.env.test`, después ejecutar las migraciones indicadas en [PHASE_3](docs/PHASE_3.md). El frontend tiene su [ejemplo](apps/web/.env.example). Si cambia el puerto API, actualizar `API_PROXY_TARGET`. No colocar secretos en variables `VITE_*`. Sin base/secreto, el acceso responde indisponibilidad.

En Windows, `db:local` inicia `pg_ctl` en una consola oculta independiente mediante [el lanzador local](scripts/start-local-postgres.ps1). Evita compartir eventos de interrupción con las consolas de herramientas; no requiere una ventana visible ni cambia el servicio de 5432. El helper solo inicia un clúster ya inicializado, sin contraseñas en argumentos. Después de una interrupción conserva los datos y espera a que termine la recuperación.

El registro público crea únicamente propietarios y exige verificar el correo. En este entorno `MAIL_TRANSPORT=file` captura enlaces en `.local/mail` y **no envía correos externos**. Para consultar el enlace del correo ficticio utilizado:

```powershell
npm.cmd run mail:read -w @el-flaco/api -- --email correo-de-prueba@example.test
```

Abrir el enlace y confirmar el correo antes de iniciar sesión. Los enlaces caducan a los 30 minutos. No hay cuenta maestra ni contraseña predeterminada. La fase 7 incorpora administración de personal e invitaciones verificadas; el primer administrador local se habilita con una cuenta propia registrada/verificada, sin mascotas ni atenciones, mediante la herramienta siguiente. No se ha promovido por defecto ninguna cuenta del usuario. SMTP y políticas institucionales siguen pendientes de validar.

```powershell
npm.cmd run admin:bootstrap -w @el-flaco/api -- --email correo-de-prueba@example.test
```

Sustituir el correo por la cuenta elegida y volver a iniciar sesión con su contraseña propia. Solo desarrollo local y sin administrador existente, incluso inactivo. Instrucciones de incorporación posterior y límites en [PHASE_7](docs/PHASE_7.md).

`VITE_DATA_SOURCE=api` consulta la API real (predeterminado). `demo` usa exclusivamente una respuesta de salud local y la interfaz lo identifica como demostración; no es autenticación ni persistencia. La configuración frontend se incorpora al compilar.

## Comprobaciones

```powershell
npm.cmd run check
npm.cmd run format:check
npm.cmd run test:e2e
```

`check` ejecuta lint, tipos (incluidas pruebas), pruebas de contratos/API y compilación. Las pruebas de autenticación requieren PostgreSQL iniciado y la base `_test` migrada. `test:e2e` compila y abre Chrome instalado mediante Playwright, con servidores locales que arranca y detiene automáticamente. Requiere puertos 3101/4173 libres; usa `.env.test`, cookies y secreto separados del desarrollo. No ejecutar pruebas API y navegador simultáneamente: el navegador limpia límites de intentos de su base aislada entre casos. Tampoco compilar durante Playwright, porque reemplaza `dist`. No hay que descargar un navegador en este equipo. En otro equipo instalar Chrome o adaptar `channel` en [playwright.config.ts](playwright.config.ts).

Después de compilar, `npm.cmd run start -w @el-flaco/api` ejecuta la API y `npm.cmd run preview -w @el-flaco/web` sirve el frontend en 4173 (en otra terminal). `preview` es para revisión local, no un servidor de producción. En un despliegue futuro se necesitará fallback SPA a index.html y proxy `/api` al backend; no se ha desplegado nada.

## Estructura

- `apps/web`: rutas, layouts, componentes, estilos y servicios de interfaz.
- `apps/api`: servidor, salud, autenticación, correo, repositorios y migraciones PostgreSQL.
- `packages/contracts`: esquemas Zod y tipos de intercambio; se compila primero.
- `tests/e2e`: comprobaciones de navegador y accesibilidad.
- `docs`: análisis, avance y decisiones; `docs/sources` conserva las referencias, fuera del bundle.

Las vistas `/base/propietario`, `/base/veterinario`, `/base/caja` y `/base/administracion` siguen siendo **previews de diseño**, sin datos privados. Los accesos reales comprueban sesión y rol en servidor. `/propietario` permite editar perfil, registrar/editar mascotas, añadir fotografías privadas, desactivar/reactivar y leer notificaciones reales. `/veterinario` incorpora el panel clínico; `/administracion` incorpora personal, propietarios/mascotas, horarios, catálogos y auditoría. `/caja` incorpora apertura/cierre, atenciones sin cobrar, punto de venta e historial de comprobantes. `/seguridad` permite revisar sesiones propias y cerrar otro dispositivo. El formulario de `/base` solo valida en memoria.

Las secciones clínicas del propietario muestran documentos publicados por el responsable; pagos muestra comprobantes propios generados en caja, sin cobros inventados. El correo de cuenta permanece verificado y de solo lectura; usa el perfil para nombre, teléfono y nacimiento. Las fotografías aceptan JPEG/PNG/WebP estática hasta 5 MiB/16 MP y se añaden tras registrar. Usar únicamente datos e imágenes ficticias. Detalle en [PHASE_4](docs/PHASE_4.md).

El portal público contiene inicio, servicios/detalles, equipo/perfiles, nosotros, contacto y opiniones. Catálogo visual, tarifas, nombres y retratos siguen siendo de demostración. Las opiniones reales solo se publican tras moderación; los textos institucionales/contacto usan la publicación expresa de fase 10 y, sin ella, muestran propuestas demostrativas o datos pendientes. Horarios/redes institucionales siguen pendientes de confirmar. `/agendar` continúa hacia `/propietario/citas/nueva`, con cuenta verificada y mascota activa; abrir un enlace no crea solicitudes.

La agenda de pruebas usa lunes a viernes, 08–17 y descanso 12–13, conforme a la elección del usuario. Solicitudes y propuestas vencen tras 24 h configurables o al inicio; el propietario cambia/cancela hasta 24 h antes. Desactivar una mascota conserva sus citas. `/propietario/citas` muestra estados/historial y `/veterinario/citas` permite gestionar solo citas asignadas. Notificaciones internas y correo capturado son persistidos; no hay envío externo. Consultar [PHASE_5](docs/PHASE_5.md) y las variables `AGENDA_*` del ejemplo API.

**Disponibilidad de personal:** no hay veterinarios ni credenciales de personal predeterminados en desarrollo. La agenda requiere una cuenta veterinaria activa/verificada, perfil habilitado y servicios asignados. El administrador incorpora personal desde invitaciones y habilita su agenda/servicios en fase 7; las altas veterinarias inician con agenda deshabilitada. En ausencia de personal muestra un estado vacío real. Los flujos de QA usan cuentas aisladas de `_test`; los cuatro retratos públicos no son cuentas de acceso ni personal confirmado.

Administración gestiona servicios, diagnósticos locales, especialidades, categorías, productos y proveedores con versiones, estados, motivos y reintentos idempotentes. Precios opcionales C$/NIO, sin tarifas precargadas; una unidad base por producto y umbrales configurables. Los cambios de personal/horario/servicios no pueden afectar atenciones vigentes. La mascota conserva citas/historia al desactivarla. Sin lectura clínica universal, reasignación clínica, borrado de historia ni publicación automática en el portal público.

Inventario de fase 8, completado: `/administracion/inventario` incorpora saldos físicos/aptos, lotes, reposición, bloqueo, ajustes, reversiones y alertas; `/veterinario/inventario` incorpora disponibilidad y consumo de consultas propias; `/caja/inventario` permite consultar disponibilidad y solicitudes de farmacia con información mínima. Cantidades con tres decimales, unidad base sin conversiones, FEFO y vencimiento al finalizar la fecha en America/Managua. Prescribir y preparar un consumo no descuentan; confirmar su uso efectivo descuenta una sola vez. Sin existencias precargadas; ventas/cobros/entrega comercial se integran en fase 9. Ver [PHASE_8](docs/PHASE_8.md).

La clínica incorpora `/veterinario` (indicadores propios), `/veterinario/agenda` y `/veterinario/pacientes`. Desde una cita confirmada asignada se inicia la consulta al llegar su horario. El responsable guarda borradores, finaliza y corrige con historial; publica por separado resumen, receta, prevención y exámenes. El propietario solo lee esas publicaciones de sus mascotas. Notas internas y borradores privados; acceso al expediente completo por asignación vigente, sin delegación. Receta y solicitud de farmacia no descuentan inventario. Catálogo diagnóstico local demostrativo, sin clasificación médica oficial ni cálculo de dosis. Detalle y límites en [PHASE_6](docs/PHASE_6.md).

El hero puede pausarse o cambiarse manualmente. El equipo avanza con el scroll en escritorio; móvil, ventanas bajas y movimiento reducido muestran todos los perfiles estáticos. Las nueve imágenes ilustrativas se sirven localmente: [prompts, origen y reproducción](docs/PUBLIC_IMAGE_PROMPTS.md). No hace falta generar o descargar imágenes para instalar o compilar.

## Documentación

Caja: `/caja` abre/cierra la jornada propia, `/caja/pendientes` recupera consultas finalizadas y `/caja/venta` permite servicios/productos con o sin cita; `/caja/ventas` conserva comprobantes. Administración supervisa/anula en `/administracion/caja`; el propietario lee los propios en `/propietario/pagos`. Configurar precios en el catálogo antes de cobrar: los vacíos bloquean la línea, sin tarifas inventadas.

Una caja abierta por cajero, C$/NIO y redondeo por línea al centavo (mitad hacia arriba); pago completo por efectivo con cambio, tarjeta o transferencia registrados sin banca. Venta/pago/stock FEFO atómicos e idempotentes. Anulación total administrativa únicamente con caja original abierta: revierte el pago y conserva la salida física, con retorno separado mediante ajuste auditado cuando corresponda. Comprobantes internos imprimibles y TXT descargable, sin validez fiscal. Detalle, comprobaciones y límites en la guía de fase 9 de abajo.

- [Diagnóstico y fuentes](docs/PROJECT_OVERVIEW.md).
- [Inventario de las 40 plantillas y pantallas pendientes](docs/SCREEN_INVENTORY.md).
- [Requerimientos, permisos y aceptación](docs/REQUIREMENTS.md).
- [Alternativas de arquitectura y estructura propuesta](docs/ARCHITECTURE.md).
- [Sistema de diseño identificado](docs/DESIGN_SYSTEM.md).
- [Modelo de información y estados](docs/DATA_MODEL.md).
- [Fases y dependencias](docs/DEVELOPMENT_PLAN.md).
- [Entrega y límites de fase 1](docs/PHASE_1.md).
- [Entrega y límites de fase 2](docs/PHASE_2.md).
- [Entrega y límites de fase 3](docs/PHASE_3.md).
- [Entrega y límites de fase 4](docs/PHASE_4.md).
- [Sistema de citas de fase 5](docs/PHASE_5.md).
- [Panel y gestión clínica de fase 6](docs/PHASE_6.md).
- [Administración y catálogos operativos de fase 7](docs/PHASE_7.md).
- [Farmacia e inventario de fase 8](docs/PHASE_8.md).
- [Caja, ventas y comprobantes de fase 9](docs/PHASE_9.md).
- [Avance](docs/PROGRESS.md), [decisiones](docs/DECISIONS.md), [validaciones](docs/TESTING.md) y [limitaciones](docs/KNOWN_ISSUES.md).

## Referencias y reproducción

`docs/sources/` conserva el contenido extraído del ZIP, el texto de la propuesta DOCX y la solicitud del usuario. Son referencias de análisis; no deben servirse como aplicación ni incluirse en el futuro paquete de producción. Los originales de Descargas no fueron modificados. La extracción del DOCX preserva párrafos y texto de tablas, no su maquetación.

Con Node.js, ejecutar desde esta carpeta:

```powershell
node scripts/audit-references.mjs
```

Genera [REFERENCE_AUDIT.json](docs/REFERENCE_AUDIT.json), con huellas SHA-256, encabezados, hosts externos, fragmentos sin destino y lógica JavaScript por plantilla. No instala dependencias ni ejecuta HTML externo. Es un inventario estático, no una prueba de navegador.

La carpeta no se ha inicializado como repositorio Git. `.gitignore` está preparado para dependencias, builds, entornos, cachés y resultados de pruebas. No se hicieron commits, push ni publicaciones.
