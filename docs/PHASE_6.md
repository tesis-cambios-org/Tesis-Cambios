# Fase 6 — Panel veterinario y gestión clínica

Estado al 13/12/2026: completada y verificada. Ejecución detenida antes de fase 7.

## Fuentes y alcance

DOCX §5 y solicitud original fase 6; RF-13 a RF-16, prevención RF-07 y prioridad profesional RF-11. Reutilizar identidad, mascotas y citas reales de fases 3–5. Los HTML V01–V04 aportan composición visual, no reglas ni registros. V05 continúa excluida.

## Acceso y publicación confirmados

D13 resuelta con las dos respuestas del usuario (D69). Expediente completo por cita confirmada/en consulta; después solo las consultas propias. Sin delegación. El responsable publica cada sección expresamente. Borradores y notas internas privados; administración y caja no acceden al módulo clínico.

Sin asignación vigente se conserva identificación mínima y las consultas propias; las declaraciones actuales de alergias/antecedentes del propietario también se excluyen del DTO. La ausencia de autorización se identifica como tal en pantalla, sin presentarla como ausencia de alergias.

## Implementación

- Contratos estrictos para contenido de consulta, prioridad validada por el profesional, mediciones opcionales, diagnóstico normalizado con texto complementario y procedimientos referenciados al catálogo.
- Prescripciones con medicamento, dosis, vía, frecuencia, duración, cantidad, unidad e instrucciones explícitas. No incluyen precios, pagos o decrementos de inventario.
- Prevención con lote y próxima dosis; recordatorio el día indicado a partir de la última versión publicada, idempotente por consulta/versión publicada/aplicación. Una corrección privada no invalida el calendario publicado. Avisos internos y correo capturado por la outbox de agenda.
- Inicio/ausencia desde una cita confirmada asignada, guardado, finalización y corrección con motivo; versiones y claves idempotentes. Una consulta por cita, bloqueo compartido con agenda y reloj PostgreSQL. El inicio espera al horario confirmado y la ausencia al término del bloque.
- Finalización identifica fecha/médico y conserva revisiones; correcciones no reabren. El historial permite consultar contenidos anteriores; DB impide sobrescribir revisiones con UPDATE. No hay DELETE clínico HTTP.
- Publicación de resumen/receta/prevención/exámenes mediante copias por sección/versión, sin notas internas. Una corrección mantiene la publicación anterior hasta autorización explícita de la nueva versión. Los nombres de diagnóstico/procedimiento se incorporan desde catálogo validado por servidor, sin aceptar etiquetas inventadas como autoridad.
- Resultados posteriores privados en PostgreSQL. Entrada hasta 5 MiB; imágenes estáticas JPEG/PNG/WebP de hasta 16 MP convertidas a WebP sin metadatos; PDF con cabecera/final reconocibles, sin afirmar análisis antimalware o sanitización completa. Descarga autenticada attachment y CSP sandbox. No se reabre la consulta; resultados y solicitudes emitidas se conservan.
- Solicitudes de farmacia conservan copia de la receta por versión, pendientes sin despacho/venta/consumo. Existencias y entrega pertenecen a fase 8; precios/caja a fases 7/9.
- Panel personal con consultas finalizadas, mascotas únicas, solicitudes pendientes y citas próximas; valoración promedio no disponible hasta fase 10. Agenda por intervalos día/semana/mes, pacientes filtrados y paginados, expediente y formulario clínico.
- Lecturas reales publicadas del propietario y descarga privada de adjuntos. Cada documento identifica mascota, cita y médico. Impresión/guardar PDF usa el navegador; vista de impresión con marca académica y PDF A4 generado en QA. No es generación PDF en el servidor ni prueba de impresora física.

## Persistencia y rutas

Migraciones 007/008 aplicadas en dev y test: catálogo académico, consulta, revisiones, publicaciones, exámenes/archivos, solicitudes de farmacia, memo idempotente y recordatorios. Se conservan tablas de receta/venta/consumo como conceptos distintos: en esta fase receta en contenido/revisión de consulta y copia de solicitud, sin tablas comerciales ni de inventario.

API veterinaria bajo `/api/v1/veterinarian/clinical`: dashboard, catalog, calendar, patients, consultations y archivos privados. Inicio/ausencia bajo `appointments/:id`; acciones de consulta save/finalize/correct/publish/pharmacy/results bajo `consultations/:id`. API propietaria `/api/v1/owner/clinical/pets/:id/:section` y `/owner/clinical/results/:id/file`. Rutas anteriores `/owner/pets/:id/records/:section` redirigen tras verificar dueño.

Interfaz: `/veterinario`, `/veterinario/agenda`, `/veterinario/pacientes`, `/veterinario/pacientes/:id`, `/veterinario/consultas/:id` y secciones clínicas existentes de cada mascota en el portal del propietario. Operativos con sidebar; propietario conserva navegación superior/banner. Consulta del expediente abre otra pestaña desde la atención para conservar el formulario actual.

## Verificación y límites

Comprobación global aprobada con 58/58 contratos/API, lint/tipos/build; después del identificador visible de mascota, 9/9 clínicas de API y tipos/build repetidos, lint/formato finales aprobados. Regresión Chrome con 42 aprobados y un fallo de selector QA, corregido; repetición final de reprogramación y clínica 3/3 aprobada. No una sola pasada 43/43. Detalle en [TESTING](TESTING.md).

Doce vistas a siete anchos: 84 combinaciones; axe en 24 superficies, teclado/foco, reducción de movimiento y texto ampliado según TESTING. Trece capturas finales inspeccionadas y un PDF en [evidencias](evidence/phase-6/README.md). Las primeras incidencias de QA y sus correcciones están registradas, sin suprimir reglas ni ampliar límites de nombres.

Tres categorías locales de diagnóstico son demostrativas y no constituyen catálogo médico institucional confirmado. No hay personal predeterminado en desarrollo; su gestión es fase 7 y la clínica se valida con fixtures aislados. D17 (almacenamiento/retención/antimalware/backup/SMTP/hosting productivo) pendiente. Inventario/despacho en fase 8, cobro en fase 9, valoraciones en fase 10. Historiales extensos requieren validación de escala/paginación antes de producción. V05 excluida. No se desplegó, publicó, hizo push ni envió correo externo.
