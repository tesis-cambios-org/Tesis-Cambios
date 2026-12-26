# Modelo conceptual y flujo de información

Fase 10: consultas administrativas agregadas con snapshot `REPEATABLE READ`, máximo 366 días y filtros parametrizados. Migración 013 añade `feedback_case`, `feedback_event`, `feedback_request`: revisión única por consulta finalizada, estados tipados por tipo, contenido original conservado, eventos inmutables y coherencia diferida caso/evento. Queja separada con cita propia opcional. Migración 014 añade `public_content`, con borrador y publicación separados/versionados y cambios en auditoría administrativa transaccional. Sin contenido institucional precargado ni cambios a 001–012. Se mantienen receta, consumo, venta/pago y reversión separados.

Modelo conceptual con implementación física por fases. Las entidades pendientes no constituyen un esquema implementado.

Estado: identidad, propietario, agenda, clínica, administración, inventario y comercio completados/verificados hasta fase 9 (D92). Migraciones 011/012 comerciales en dev/test; fase 10 sin iniciar.

## Comercio de fase 9 — implementación verificada

Migraciones 011/012, sin datos comerciales semilla. `commerce_session` conserva cajero, apertura y un único cierre con esperado/contado/diferencia; índice parcial impide dos cajas abiertas por cajero. `commerce_sale` conserva intento único, código, sesión/cajero, cita/propietario opcionales, instantánea comercial y operación de inventario. Índice parcial por cita impide dos cobros vigentes, incluso con claves diferentes.

`commerce_line` conserva referencias a servicio/producto, cantidad decimal, precio y redondeo por línea; `commerce_payment` es único por venta, con medio, recibido, cambio y referencia. `commerce_dispatch` vincula solicitud original y resultado declarado; receta clínica inmutable. `commerce_void` conserva administrador/motivo/fecha y referencia al pago original a través de la venta. El estado cambia a anulado, sin borrar/reponer stock ni alterar sus importes. Cierre y registros económicos protegidos ante UPDATE; triggers diferidos comprueban suma, pago y estado de reversión final. Migración 012 refuerza la comprobación desde pago/anulación sin editar 011 aplicada.

`inventory_operation.kind='sale'` y movimientos negativos FEFO usan las mismas restricciones de saldo/lote apto de fase 8; revertir genéricamente una operación comercial se rechaza. Las claves idempotentes se conservan en `inventory_request`, con prefijo de acción comercial, actor/hash/resultado. Intento de venta además único globalmente; reintentos no crean nuevos pagos o salidas. Bloqueo actor → agenda compartida → lotes ordenados, compatible con clínica/administración. Propietario lee solo sus ventas asociadas, cajero las propias y administrador supervisa; ninguno recibe expediente completo por estas rutas.

## Inventario de fase 8 — detalle

Migración 010: `inventory_lot` conserva producto, código único por producto sin distinguir mayúsculas, vencimiento, unidad/clasificación originales, bloqueo y versión. La clasificación de perecedero del producto se conserva después de crear su primer lote. `inventory_movement` registra delta decimal `numeric(15,3)` no nulo/cero, lote y operación, con nombre/código/unidad históricos. El saldo se deriva de la suma de movimientos; no existe otro contador de existencias que deba sincronizarse.

`inventory_operation` registra reposición, ajuste, consumo, reversión o estado de lote, actor, fecha, motivo y metadatos de origen. Reversión única mediante FK al original; reposiciones preservan proveedor/precio de compra opcionales como instantánea del evento, sin cambiar tarifas de catálogo. Triggers rechazan UPDATE de operaciones/movimientos y metadatos originales de lote. La API no elimina historia. Bajas por pérdida, daño o vencimiento requieren confirmación administrativa, sin descarte automático de existencias físicas.

`inventory_consumption` separa solicitud y confirmación: consulta/responsable propios, líneas y motivo conservados; estado pendiente → confirmado/cancelado una sola vez. Operación de consumo única por solicitud. Preparar no reserva stock; confirmar revalida y distribuye FEFO apto. Reversión conserva el estado histórico y se proyecta como revertido por su operación relacionada. `inventory_request` protege reintentos por actor/clave/hash.

Transacción: actor activo/verificado y rol `FOR SHARE` → bloqueo común de agenda → lotes en orden. Administración de cuentas mantiene el orden D79; sus bloqueos `NO KEY UPDATE` permiten las FK de eventos. Trigger de inserción bloquea el lote, comprueba saldo no negativo, sentido de reposición/consumo, unidad y aptitud para consumo. Cálculos con enteros de milésimas/decimales, sin floats; fecha local de DB America/Managua y vencimiento inclusive (D82/D83). Existencia física incluye vencidos/bloqueados; apta exige producto activo y lote habilitado no vencido. Alertas derivadas de saldo apto y umbrales configurados, sin valores institucionales implícitos.

`clinical_pharmacy_request` conserva la receta original y sigue sin marcar entrega ni pago; caja accede solo a identificadores y prescripción necesarios. Sin tablas de venta, caja, comprobante o devolución todavía. La integración comercial se realiza en fase 9 con sus propios eventos atómicos.

## Administración de fase 7

Migración 009: `admin_catalog` identifica especialidades, categorías, proveedores y productos con código único por tipo, estado, marca demostrativa y versión. `admin_product` normaliza unidad base, precios `numeric(10,2)` opcionales NIO, mínimos/anticipación y perecedero; categoría/proveedor con claves foráneas compuestas que preservan el tipo. `admin_vet_specialty` vincula especialidades con el perfil de agenda. `agenda_service` añade versión/precio opcional; `clinical_diagnosis_catalog` y `agenda_veterinarian` añaden versiones. No se alteran las migraciones anteriores.

`admin_staff_invitation` conserva correo/rol elegido por administración, vigencia, revocación y aceptación por cuenta verificada coincidente. Veterinario incorporado con agenda deshabilitada; el administrador habilita horario/servicios después. El bootstrap local y la aceptación revocan sesiones mediante el trigger de identidad existente. No permiten cambio de rol con mascotas/atenciones. `admin_request` memoriza reintentos por actor/clave/hash; `admin_audit` conserva actor, motivo y antes/después administrativos, sin credenciales ni contenido clínico.

Mutaciones: bloqueo administrativo → cuentas afectadas ordenadas → bloqueo común de agenda. Las reservas originales y propuestas se comprueban antes de cambiar horarios/servicios. Desactivación de mascota conserva atenciones; desactivación de personal con atenciones vigentes se rechaza. Catálogos inactivos conservan vínculos históricos y correcciones sin cambios en sus elementos. Recordatorios de publicaciones previas no dependen de que siga activo su autor. El acceso administrativo sigue excluyendo el contenido clínico. No existen tablas de stock, lotes, movimientos, ventas o pagos.

Las cuentas afectadas usan `FOR NO KEY UPDATE`: excluye comprobaciones concurrentes de actor `FOR SHARE`, pero permite `KEY SHARE` de las FK de notificaciones. Los IDs no cambian. La reserva no bloquea la cuenta del médico después del bloqueo de agenda; valida su estado mientras los cambios administrativos están serializados por ese bloqueo y conserva `FOR SHARE` del perfil y servicio. Evita ciclos entre reserva/configuración y publicación/desactivación. D79 documenta las dos carreras PostgreSQL reproducidas y verificadas.

## Implementación clínica de fase 6

Migraciones 007/008: `clinical_consultation` única por cita con mascota/responsable y contenido clínico versionado; `clinical_revision` conserva cada contenido y motivo, con trigger que rechaza UPDATE. Diagnósticos/procedimientos referencian catálogos; servidor conserva nombre/código en el contenido. Recetas y prevención son documentos clínicos dentro de esa versión, sin ventas o movimientos de inventario.

`clinical_publication` conserva copias por sección/versión, responsable/fecha y prohibición DB de `internalNotes`; no modifica el borrador ni publica automáticamente una corrección. `clinical_exam_request` conserva solicitudes emitidas; `clinical_exam_result` añade archivos privados/resultados incluso tras cerrar, con responsable/fecha y publicación separada. `clinical_pharmacy_request` conserva la prescripción solicitada por consulta/versión; solo pendiente en fase 6, sin venta/consumo. `clinical_request` memoriza respuestas idempotentes por actor/clave/hash. `clinical_reminder` garantiza un recordatorio por versión/aplicación, ligado al evento/outbox común.

Acceso completo al paciente solo por cita confirmada/en consulta asignada; las consultas propias se conservan después. Mutaciones solo del responsable y permisos verificados también dentro de transacción. Bloqueo compartido con agenda para inicio/finalización y modificaciones, versiones y unicidad consulta/cita. Caja/administración no heredan lectura clínica.

## Entidades y relaciones

| Área | Entidades y relaciones principales |
|---|---|
| Identidad | Usuario → perfil propietario o personal; rol/permisos; verificación; sesión; recuperación; términos aceptados |
| Mascotas | Propietario 1:N Mascota; especie/raza; estado activo; nacimiento conocido o edad aproximada fechada; alergias/rasgos; expediente independiente |
| Catálogos | Veterinario/especialidad/servicio habilitado; servicio/procedimiento → versiones de precio; horarios/descansos/ausencias |
| Agenda | Cita → mascota, veterinario, servicio, intervalo, código único; urgencia percibida y prioridad validada; historial de estado; propuesta de reprogramación y vencimiento de reserva |
| Clínica | Cita → consulta; consulta → diagnósticos, mediciones, procedimientos realizados, recomendaciones, revisiones auditadas; expediente agrega las atenciones de una mascota |
| Documentos | Consulta → solicitudes/resultados de examen y archivos privados; publicación autorizada con responsable/fecha |
| Prescripción | Consulta 1:N recetas; receta 1:N líneas con medicamento e indicación completa; solicitud de despacho; entregas parciales por línea |
| Prevención | Mascota → aplicaciones de vacuna/desparasitación, profesional, lote, siguiente dosis y recordatorio |
| Inventario | Producto → categoría/unidad/proveedor(es); producto 1:N lotes; movimientos por lote con origen, motivo, responsable, evento único; consumo clínico vinculado a consulta |
| Comercio | Venta → líneas con snapshot de precio, cantidad y concepto; vínculo opcional cita/prestación/receta; pago, comprobante, caja/turno/cajero; anulación y reversión |
| Atención al usuario | Consulta completada → valoración única y moderación; propietario → quejas/respuestas/historial |
| Transversal | Auditoría; evento/outbox → notificaciones internas y correo; ajustes configurables versionados |

Identificador interno opaco separado del código público de cita/venta. El DOCX ejemplifica `CIT-2026-0045`; el ZIP usa `EF-2026-014`. El formato exacto es configurable/pendiente, la unicidad y permanencia son obligatorias. Nunca codificar permisos mediante el conocimiento del código.

Importes monetarios con precisión decimal o unidades menores, no aritmética binaria imprecisa. Cantidades/unidades coherentes para frascos, tabletas, dosis y consumo parcial; conversión de unidades pendiente de catálogo validado.

## Estados de cita

```mermaid
stateDiagram-v2
  [*] --> Pendiente
  Pendiente --> Confirmada: acepta veterinario
  Pendiente --> Rechazada: motivo
  Pendiente --> Cancelada: cancelación permitida
    Pendiente --> Cancelada: vence reserva, con motivo
  Pendiente --> ReprogramacionPendiente: propone médico
  Confirmada --> ReprogramacionPendiente: propone médico
  ReprogramacionPendiente --> Confirmada: acepta propietario y se valida disponibilidad
  ReprogramacionPendiente --> Cancelada: cancelación permitida
  Confirmada --> EnConsulta: inicia médico autorizado
  Confirmada --> NoAsistio: registra ausencia
  Confirmada --> Cancelada: cancelación permitida
  EnConsulta --> Completada: finaliza médico
```

En fase 5 el vencimiento se registra como cancelación con motivo, conservando los ocho estados documentales. D59/D60 resuelven pendientes y propuestas: original y alternativa permanecen reservadas mientras se responde; rechazar/vencer conserva estado/plazo original. Si la solicitud original pendiente vence antes, se cancelan ambas reservas. «En sala de espera» de las plantillas no sustituye los estados del DOCX.

La propuesta custodia la disponibilidad original/nueva y resuelve carreras dentro de transacción. No confirma silenciosamente el cambio de un veterinario. «Hasta 24 horas antes» incluye el instante exacto de 24 h; cálculos con reloj PostgreSQL y America/Managua.

## Implementado en fase 5

`agenda_service`, `agenda_veterinarian`, `agenda_vet_service` y `agenda_absence` sostienen disponibilidad. Catálogo académico sin precios y sin cuentas de personal precargadas en desarrollo. `agenda_appointment` conserva UUID, código único por secuencia, dueño/mascota/profesional/servicio, estado, versión, motivo, urgencia declarada, plazo y propuesta. `agenda_reservation` mantiene original/propuesta separadas, con intervalos de una hora y unicidad médico/inicio y mascota/inicio. No se admite inicio fraccionado, por lo que estas restricciones cubren los solapamientos del dominio actual.

`agenda_event` conserva actor, acción, versión, instante e instantánea del horario/estado. `agenda_request` guarda hash y respuesta de operaciones idempotentes por actor/clave. `agenda_mail_outbox` referencia al evento, con intentos, reintento y entrega; aviso interno y correo en cola se insertan en la transacción de agenda. FK restrictivas evitan borrar citas con su historia; solo se liberan reservas temporales. La limpieza de fixtures se limita a cuentas registradas por cada archivo de QA y sus relaciones. Migraciones 005/006; detalle en PHASE_5.md.

## Estados independientes

- Pago de atención: pendiente, pagado, no aplica, conforme RN-09. Una anulación conserva el registro y provoca un resultado de pago según política aprobada.
- Receta: documento clínico original; despacho derivado pendiente/parcial/completo/no realizado, sin reescribir la prescripción.
- Queja: pendiente → en revisión → resuelta, conservando respuestas.
- Valoración: una por consulta completada; estado de publicación separado del valor 1–5.

## Flujo integrado

```mermaid
flowchart LR
  Cuenta[Cuenta verificada] --> Mascota
  Mascota --> Cita[Reserva y confirmación]
  Cita --> Consulta
  Consulta --> Expediente
  Consulta --> Receta
  Consulta --> Prestaciones[Servicios y procedimientos realizados]
  Receta --> Despacho[Selección real de medicamentos]
  Prestaciones --> Venta[Venta por código de cita]
  Despacho --> Venta
  Productos[Productos adicionales o venta independiente] --> Venta
  Venta --> Confirmacion[Pago y salida efectiva atómicos]
  Confirmacion --> Comprobante
  Confirmacion --> Inventario
  Consulta --> Consumo[Consumo clínico confirmado]
  Consumo --> Inventario
  Confirmacion --> Reportes
  Expediente --> Portal[Lectura autorizada del propietario]
```

La API de caja proyecta únicamente datos necesarios de identificación, prestaciones, receta y pago. Los indicadores se derivan de las mismas entidades persistidas. No crear datasets incompatibles por pantalla. La outbox se confirma con el evento principal; una caída del correo no debe duplicar venta ni perder el aviso.

## Implementado en fase 3

Solo persistencia de identidad: `auth_user` (perfil mínimo, cuatro roles, activo, correo verificado y aceptación versionada), `auth_account` (credencial con hash), `auth_session`, `auth_verification` y `auth_rate_limit`. Tablas propias: `auth_email_challenge` (hash, caducidad y consumo), `auth_audit`, `auth_request_budget` y `app_migrations`. Restricciones/índices en `apps/api/migrations`; cambios de rol/correo/activación o retirada de verificación revocan sesiones auditadamente. Verificación transaccional con bloqueo por usuario. Las demás entidades de este documento siguen siendo diseño para sus fases, sin tablas ni datos clínicos reales.

## Implementado en fase 4

`owner_pet` referencia al dueño autenticado; edad exacta o aproximada fechada, datos identificativos y antecedentes declarados, estado, versión y fotografía WebP privada. Unicidad dueño/clave de registro y hash del contenido para idempotencia. `auth_user.profileVersion` protege el perfil de sobrescrituras. `owner_audit` conserva antes/después de cambios; las fotos solo registran cambio de presencia, no duplican binarios en auditoría. `owner_notification` contiene eventos internos reales y fecha de lectura. FK de dueño con RESTRICT y limpieza exclusiva de fixtures en QA. No existen tablas de consultas, vacunas, recetas, exámenes o comprobantes; sus lecturas responden pendientes y vacías con autorización por dueño, sin inventar registros.
