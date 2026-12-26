# Fase 7 — Administración y catálogos operativos

Fecha: 13/12/2026, America/Managua. Fase completada y verificada; cierre D80. Autorización D74 y respuestas D75–D77. Alcance: solicitud fase 7, DOCX §8 y RF-23; inventario, cobros y reportes avanzados continúan en fases 8, 9 y 10.

## Funcionalidad

- `/administracion`: entrada operativa y navegación real, sin indicadores de ingresos o existencias inventados.
- `/administracion/personal` y `/administracion/propietarios`: búsqueda, estados, paginación, edición de identificación y activación/desactivación. Cuatro roles, comprobados también en servidor. Correo y contraseña conservan sus flujos de identidad.
- `/administracion/invitaciones`: altas autorizadas para veterinario, cajero o administrador. Invitaciones de siete días, revocables y ligadas al correo. La persona registra su propia cuenta, acepta las condiciones académicas, verifica su correo y acepta en `/personal/activacion`. Una cuenta con mascotas/atenciones no puede cambiar de rol. El alta de veterinario inicia con agenda deshabilitada y sin servicios asignados.
- `/administracion/mascotas`: búsqueda, alta para un propietario activo/verificado, corrección de identificación y desactivación/reactivación. Nacimiento o edad aproximada fechada; sin inventar antecedentes clínicos. Conserva propietario, citas, solicitudes e historia; sin transferencia de propiedad. Avisa al propietario mediante notificación interna.
- `/administracion/horarios/:id`: días, descansos, ausencias, servicios y especialidades por médico. Jornada 08–17 y bloques de una hora conservados. Comprueba original y alternativa de cada propuesta. Rechaza cambios que afecten atenciones vigentes; no reasigna ni cancela automáticamente.
- `/administracion/catalogos/:kind`: servicios, diagnósticos locales, especialidades, categorías, productos y proveedores. Alta, búsqueda/paginación, edición, desactivación reversible y clasificación demostrativa explícita. Servicios conservan duración de 60 minutos. Diagnósticos son apoyo al registro profesional, sin diagnóstico automático.
- `/administracion/auditoria`: actor, fecha, acción, registro y motivo, con paginación. Instantáneas administrativas conservadas en servidor; sin contraseñas, sesiones ni contenido clínico en la respuesta.

## Precios y productos

Precios opcionales en NIO (C$), PostgreSQL `numeric(10,2)` y valores decimales como texto en el contrato; no se calculan importes monetarios con floats ni se precargan tarifas. Vacío significa precio no definido, no precio cero. Proveedores con contacto opcional, sin datos institucionales inventados.

Producto con categoría obligatoria, proveedor opcional, una unidad base explícita e inmutable, compra/venta opcionales, marca de perecedero, mínimo en unidades enteras de la unidad base y anticipación de vencimiento opcionales. No hay conversión de presentaciones. La precisión de movimientos fraccionarios deberá concretarse antes de fase 8 si se requiere. No existen lotes, existencias, entradas, FEFO, consumo, despacho, ventas ni ejecución de alertas en esta fase.

Desactivar una categoría/proveedor conserva referencias existentes; las altas y nuevas asignaciones exigen referencias activas y del tipo correcto. Desactivar un servicio con atenciones vigentes se bloquea. Las correcciones clínicas conservan elementos históricos sin cambios aunque se desactiven sus referencias, con etiquetas tomadas del registro previo; no se aceptan etiquetas inyectadas por cliente ni nuevos usos de catálogos inactivos. Publicaciones y avisos preventivos conservan vigencia aunque se desactive al autor. El worker no concede acceso clínico a cuentas administrativas.

## Primer administrador local

No se habilitó ninguna cuenta real ni se inventaron credenciales. El mecanismo aprobado es una herramienta de instalación para el operador local:

1. Registrar una cuenta propia en `/registro`, usando datos ficticios en este prototipo.
2. Consultar su verificación con `npm.cmd run mail:read -w @el-flaco/api -- --email correo-de-prueba@example.test` y confirmar el enlace.
3. Antes de registrar mascotas o atenciones en esa cuenta, ejecutar `npm.cmd run admin:bootstrap -w @el-flaco/api -- --email correo-de-prueba@example.test`, sustituyendo el correo por el elegido.
4. Iniciar sesión de nuevo con su contraseña propia. El cambio de rol revoca sesiones anteriores.

Solo desarrollo local, cuenta activa/verificada, sin mascotas/atenciones y sin ningún administrador existente, incluso inactivo. No sirve para restablecer o eludir un acceso administrativo existente. No hay endpoint HTTP de bootstrap ni contraseña predeterminada. Altas siguientes: invitación administrativa y aceptación del destinatario. Verificación y recuperación siguen capturadas en el buzón local; crear invitaciones muestra las instrucciones y **no envía mensajes externos**.

## Integridad y permisos

Migración 009 aplicada en dev y `_test`, sin modificar las ocho migraciones anteriores. Reutiliza cuentas, servicios, mascotas, agenda e historia existentes. Productos con FK por tipo para categoría/proveedor; especialidades por médico; auditoría y ledger de reintentos administrativos. Altas y cambios con claves idempotentes y versiones, salvo aceptación de invitación que es de un solo uso y revoca la sesión al cambiar de rol. Auditoría y notificaciones se confirman en la misma transacción.

Mutaciones administrativas serializadas por bloqueo administrativo; cuentas afectadas bloqueadas en orden antes del bloqueo compartido de agenda, igual que las operaciones clínicas. Se vuelve a comprobar el rol/estado dentro de cada transacción. Origen/cabecera, presupuesto de solicitudes, Zod estricto y UUID en servidor. No se puede retirar el propio acceso administrativo ni dejar el sistema sin administrador activo/verificado. Cuentas con mascotas/atenciones conservan su rol. La desactivación de personal con atenciones vigentes se rechaza y la desactivación efectiva revoca sesiones en DB.

Las cuentas afectadas usan `FOR NO KEY UPDATE`, compatible con las FK de avisos y excluyente con comprobaciones de actor. Las reservas conservan bloqueos de perfil/servicio, sin bloquear una cuenta ajena después de tomar el bloqueo común de agenda. Dos pruebas controladas de carrera reprodujeron interbloqueos antes de corregirlo; después pasan la reserva frente a cambio incompatible (409) y la publicación frente a desactivación del propietario. Ver D79 y TESTING.md.

Administración ve identificación y estados de mascotas, sin alergias, observaciones privadas, diagnósticos, recetas, notas internas ni archivos clínicos. Sin delegación ni modificación de expedientes. `/base/*` sigue como referencia. Los catálogos operativos no publican automáticamente servicios, tarifas o personal en el portal público demostrativo.

## Validación y límites

Comprobación global final aprobada: lint, tipos, **74/74 contratos/API** y compilación; trece administrativas y tres de concurrencia, además de las anteriores. Formato aprobado. Regresión Chrome anterior: 33/36 aprobadas; tres incidencias de QA corregidas (título, selector y presupuesto de axe). Pasada específica final: **8/8 aprobadas en 9.4 min**, con las cuatro administrativas, acceso por roles/enlaces, recorrido clínico y barrido del propietario. No se declara una pasada única 36/36. Administración: 91 combinaciones de vista/anchura, axe en 28 superficies, teclado, movimiento reducido y texto al 200 % con contenido real. Trece capturas finales inspeccionadas. Ver TESTING.md para fallos intermedios y límites. Datos de QA ficticios y bases separadas. El bootstrap positivo se verifica con las nueve migraciones en un esquema PostgreSQL transaccional aislado que se revierte completo; no promueve cuentas del usuario.

[Índice de capturas](evidence/phase-7/README.md). El ZIP D02/D03 aporta referencia de sidebar, tablas, tipografía y color; se reutilizan componentes locales en lugar de copiar páginas. Las altas por invitación y los estados/contadores vacíos son implementación funcional propia; no se trasladan precios, perfiles, alertas o indicadores inventados de las plantillas. Las secciones de reportes/stock/caja se mantienen fuera del alcance de esta fase.

SMTP externo, políticas/retención, respaldo/restauración y despliegue continúan pendientes (D17). Sin certificación WCAG, pentest independiente, lector de pantalla, carga o navegadores adicionales. No se autoriza avanzar a fase 8 al cerrar esta entrega.
