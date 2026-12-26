# Fase 5 — Sistema de citas

Entrega completada: 13/12/2026, America/Managua. Fase 6 sin iniciar; se espera nueva continuación tras esta entrega.

## Alcance y políticas

Continuación autorizada tras entregar fase 4. Se implementan catálogo de agenda, selección de mascota/servicio/veterinario, disponibilidad, solicitudes, código estable, confirmación/rechazo, cambios del propietario, propuestas médicas y respuestas, cancelación, historial y avisos. El panel clínico, consultas y expedientes quedan en fase 6.

El usuario eligió lunes a viernes, 08:00–17:00, descanso 12:00–13:00 y fines de semana cerrados para la agenda de pruebas. Los bloques duran una hora y el último comienza a las 16:00. Es configuración demostrativa; no es confirmación del horario institucional. Cada perfil persistido admite días/descansos y ausencias; su administración llegará en fase 7.

Las solicitudes pendientes vencen tras 24 horas o al inicio de la cita, lo que ocurra primero. Se registran como canceladas con motivo «Reserva temporal vencida», sin borrar historia ni agregar un noveno estado público. `AGENDA_PENDING_HOURS` permite ajustar el plazo (1–168 h).

Las propuestas médicas conservan la reserva original y reservan la alternativa hasta aceptación, rechazo o vencimiento. `AGENDA_PROPOSAL_HOURS` comienza en 24 h y se limita por el primero de ambos inicios. Rechazar o vencer devuelve el estado/plazo originales; una solicitud original pendiente no obtiene una extensión por recibir una propuesta y, si vence antes, se liberan ambas reservas. Aceptar confirma la alternativa y libera el original. No se ejecutan cambios médicos sin respuesta del propietario.

El cambio iniciado por propietario requiere disponibilidad y nueva confirmación; libera el bloque anterior de forma atómica. Cambiar/cancelar está permitido hasta exactamente 24 horas antes del inicio original, con reloj de PostgreSQL. Las respuestas a propuestas médicas se permiten hasta su vencimiento aunque resten menos de 24 h. La ventana móvil de consulta/reserva es configurable con `AGENDA_HORIZON_DAYS`, inicial 90 días. No se habilitan bloques de distinta duración por una plantilla.

El usuario eligió permitir desactivar mascotas conservando citas y solicitudes pendientes, sin cancelarlas automáticamente. Confirmación/cancelación y respuesta a una propuesta ya reservada siguen disponibles. Una mascota desactivada no puede solicitar nuevos horarios; primero debe reactivarse.

## Datos y seguridad

Migraciones 005 y 006 agregan servicios demostrativos sin precios, perfiles veterinarios ligados a cuentas, asignaciones de servicios, ausencias, citas, reservas originales/propuestas, eventos con instantánea, claves de reintento y outbox. Las migraciones anteriores permanecen intactas. El código `CIT-año-secuencia` usa secuencia global sin truncar: es único y estable, pero no sustituye la autorización mediante UUID y dueño/médico asignado.

No se convierten los cuatro perfiles públicos ficticios en cuentas ni se asignan contraseñas a personal de desarrollo. El catálogo solo ofrece veterinarios verificados/activos con perfil habilitado y servicio asignado. En desarrollo sin personal habilitado se muestra un estado vacío real. Las cuentas y asignaciones de personal de QA pertenecen exclusivamente a `_test`; la administración de personal corresponde a fase 7. No hay tarifa institucional implícita, pagos ni datos clínicos precargados.

Cada mutación comprueba sesión, rol, cuenta verificada/activa en DB, pertenencia o asignación, origen/cabecera, versión y clave idempotente. Cambios repetidos con la misma clave/cuerpo devuelven el resultado guardado; reutilizarla para otros datos devuelve conflicto. Un segundo actor o una versión antigua no puede sobrescribir el registro. Confirmación y aceptación revalidan horario/ausencias/habilitación antes de resolver.

Las reservas solo admiten inicios exactos 08–16 en America/Managua y duración de una hora. Unicidad `(veterinario,inicio)` y `(mascota,inicio)` impide solapamientos dentro de ese dominio; intervalos contiguos sí se permiten. El bloqueo transaccional de la agenda de una sucursal ordena creación, cambios, respuestas y expiración. No se depende de una comprobación previa del navegador. Citas, reservas, instantánea, aviso interno y correo en cola se confirman o revierten juntos.

La presentación React se separa de servicios de cliente, contratos Zod, rutas autenticadas y repositorio de agenda. No hay tokens ni datos clínicos almacenados en localStorage/sessionStorage. Las rutas `/base/*` conservan su carácter de referencia.

## Recorrido

- `/agendar` continúa hacia una solicitud autenticada. La selección pública de servicio se conserva tras acceso; los retratos públicos no se convierten en asignación veterinaria.
- `/propietario/citas`: listado paginado y filtrado por estado; vacío real sin citas inventadas.
- `/propietario/citas/nueva`: selección de mascota activa con paginación, servicio, veterinario, fecha, horarios disponibles, motivo, observaciones y urgencia percibida; revisión antes de enviar.
- `/propietario/citas/:id`: detalle, vencimiento, historial, cancelación/cambio y respuesta a propuesta según estado/plazo.
- `/veterinario/citas` y `/:id`: únicamente solicitudes/citas asignadas, con confirmación, rechazo justificado y propuesta; sidebar operativa existente. No se adelanta el panel clínico de fase 6.
- El endpoint preparatorio `/api/v1/owner/records/appointments` redirige a la lista real; pagos y lecturas clínicas continúan pendientes de sus fases.

La urgencia es declarada por el propietario, no una prioridad validada ni diagnóstico. La interfaz no garantiza atención inmediata. En emergencia invita a contactar directamente a una clínica; el teléfono de El Flaco permanece pendiente, sin inventarlo.

## Adaptación de referencias

Adaptación visual: C13–C18 conserva selección, motivo/urgencia, profesional, horario, revisión y confirmación, agrupados en tres secciones numeradas, diálogo de revisión y detalle persistido. C19–C23 aporta tarjetas de gestión con acciones reales por estado/plazo. V02 solo aporta la revisión de solicitudes asignadas necesaria para cerrar citas; sus calendarios, indicadores y clínica permanecen en fase 6. Se mantienen DM Sans/Lucide locales, colores, banner compartido y los dos tipos de navegación. Las fuentes archivadas no se ejecutan ni se copian como páginas completas.

## Mantenimiento y correo

El proceso API barre vencimientos y recordatorios cada 30 segundos, además de resolver vencimientos antes de operar/leer agenda. Si estuvo detenido, el siguiente barrido o acceso recupera los pendientes. Un recordatorio se genera una vez por versión de cita confirmada dentro de las próximas 24 h. No se registra ausencia ni consulta completada automáticamente.

El envío ocurre después de la transacción de agenda, desde `agenda_mail_outbox`. El buzón local escribe un archivo determinista por evento: un reintento tras caída reconoce el archivo existente y no lo duplica. Los fallos de entrega conservan el aviso pendiente y reintentan tras un minuto; no hacen parecer fallida una reserva ya confirmada en DB. Los correos no incluyen síntomas ni observaciones clínicas. No hay buzón HTTP público.

El entorno usa `MAIL_TRANSPORT=file`, sin envío externo. SMTP queda preparado conforme a la configuración de identidad, sin entrega externa validada ni autorización para publicar/usar datos reales. SMTP tiene semántica de al menos una vez: una caída después de entregar y antes de marcar DB puede repetir el correo; el identificador de mensaje es estable, pero no garantiza deduplicación del receptor.

## Validación

Comprobación global superada: 46/46 contratos/API, lint, tipos y build; formato correcto. Regresión Chrome: 38 aprobados de 41 en 6.0 min, con tres fallos de QA corregidos (esperar fin real de animaciones al medir contraste y actualizar la expectativa de Mis citas). Esos tres terminaron 3/3 en 45.2 s, con tipos/lint también comprobados. No se afirma una sola pasada 41/41. Los cinco casos específicos de citas pasaron en la regresión general; el barrido de citas cubre 35 combinaciones, axe en diez superficies a 1440/390, errores/foco/teclado, movimiento reducido y fuente ampliada. Diez capturas finales inspeccionadas en [evidencia](evidence/phase-5/README.md).

40/40 fuentes originales conservan SHA-256; bundle sin valores de secretos/URL DB; enlaces propios correctos y auditoría de producción con cero vulnerabilidades conocidas. Desarrollo responde 200 en 3001/5173, fase 5 y DB `ready`; QA 3101/4173 detenido por Playwright. Detalles de comprobaciones reales, simulaciones, interrupción y límites en [TESTING](TESTING.md) y [KNOWN_ISSUES](KNOWN_ISSUES.md). Sin despliegue, publicación, push ni mensajes externos.
