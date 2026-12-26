# Fase 10 — Administración avanzada y reportes

Autorizada el 14/12/2026 tras entregar fase 9 (D93). Completada/verificada (D98); detenerse antes de fase 11 hasta una nueva continuación después de esta entrega. Sin despliegue, push o publicación externa. Políticas confirmadas/aclaradas D94–D96; diseño técnico D97. Referencias: solicitud original fase 10/administración, DOCX §3/8 y RN-13, RF-23–25.

## Comportamiento implementado

- Dashboard administrativo: cuentas/mascotas/médicos activos, citas, consultas, ventas/ingresos, satisfacción aprobada, quejas y alertas actuales de inventario. Filtros y fechas de cada indicador indicados.
- Supervisión de agenda sin motivo clínico ni expediente; ventas/cajas y sus comprobantes/anulaciones conservan D88–D90.
- Una valoración por consulta completada propia, 1–5 y comentario opcional. Inicialmente privada; administración aprueba u oculta con motivo, conserva historial y publica solo nombre de pila, médico, puntuación y comentario. Promedios públicos y personales exclusivamente de aprobadas; perfiles visuales demostrativos no se vinculan por coincidencias de nombres a cuentas reales.
- Quejas independientes y privadas, con cita propia opcional. Pendiente → en revisión → resuelta; respuestas visibles al propietario, reapertura con motivo e historial inmutable. Sin acceso automático del médico señalado. Aviso interno al propietario; sin correo externo.
- Reportes clínicos: enfermedades/categorías diagnósticas más atendidas por especie/certeza, vacunas/desparasitaciones más aplicadas, medicamentos más recetados, exámenes y mascotas únicas. Versión vigente de consultas finalizadas; no se suman revisiones. No se exponen identidades de pacientes, notas, detalle diagnóstico libre, dosis/instrucciones, lotes ni archivos clínicos.
- Productos/medicamentos más vendidos: frecuencia de ventas vigentes, cantidad por unidad base, importe y categoría. Filtrar categoría de medicamentos cuando exista; no clasificar automáticamente todo producto como medicamento ni convertir unidades clínicas/comerciales. Recetado, vendido, consumido y aplicado separados.
- Actividad de personal: consultas/mascotas únicas, promedio aprobado y conteos de quejas vinculadas. No evaluación automática de calidad ni determinación de responsabilidad.
- Textos públicos de inicio/nosotros/misión/visión/contacto: borradores separados, publicación expresa con confirmación de revisión, retiro y auditoría. Sin datos institucionales precargados ni publicación automática de catálogos. Imágenes/banners/perfiles demostrativos mantienen sus etiquetas. Contacto exclusivamente dirección, ubicación, teléfono y correo, sin mapa/formulario público.

## Rutas y persistencia

Web: `/administracion`, `/administracion/reportes`, `/administracion/opiniones`, `/administracion/opiniones/:id`, `/administracion/contenido`, `/propietario/opiniones`, `/propietario/opiniones/:id`, `/opiniones` e inicio con opiniones aprobadas. Acceso propietario desde su cita completada y menú; administración con sidebar, propietario/público con navegación y banners compartidos.

API: GET `/api/v1/administrator/reports` y `/reports/filters`; GET/POST `/api/v1/owner/feedback`, GET detalle/eventos propios; GET lista/detalle/eventos y POST moderación/seguimiento en `/api/v1/administrator/feedback`; GET `/api/v1/public/reviews`; GET administración y POST edición/publicación/retiro de `/api/v1/administrator/content`; GET `/api/v1/public/content`. Paginación de opiniones/quejas/eventos de veinte registros. Permisos también por actor/registro en servidor, origen y claves de reintento en mutaciones.

Migraciones 013/014 en dev/test, conservando 001–012. Unicidad de valoración por consulta respaldada por índice; eventos/versiones y coherencia de estado/auditoría protegidos por triggers. Contenido institucional sin precarga. Borradores/resultados privados no se guardan en almacenamiento del navegador. Se bloquea cambio de rol de cuentas con historia de opiniones/quejas. Bootstrap existente se verifica con las catorce migraciones, sin promover ninguna cuenta real.

## Interpretación y límites

Reportes con snapshot PostgreSQL REPEATABLE READ, máximo 366 días inclusivos en America/Managua. Agenda por fecha programada; clínica por finalización, aplicaciones por fecha de aplicación; opiniones/quejas por envío y estado vigente; ventas por fecha de registro/estado vigente; anulaciones por fecha del acto; cajas por cierre. Inventario reconstruido hasta la fecha final, con bloqueo/actividad actuales y vencimiento a esa fecha; no fotografía histórica de bloqueos. Nombres/filtros de catálogo actuales, importes comerciales históricos. Las categorías diagnósticas locales de demostración no equivalen a clasificación médica oficial; el reporte no extrae enfermedades del detalle clínico libre.

Tablas detalladas acotadas explícitamente: 500 citas/productos, 1000 grupos clínicos/lotes/productos vendidos y 2000 grupos de movimientos. Agregados financieros no se truncan. Consultas sin cobro vigente por conteo; la aclaración del usuario amplía indicadores, pero no confirma estimar deudas con precios actuales. No se inventan importes pendientes ni se presupone compra de una receta.

Excel SpreadsheetML `.xml` con celdas explícitas de texto y filtros legibles, no `.xlsx`; PDF mediante impresión del navegador. Exportan las mismas tablas/límites visibles. Sin cambios de stack o dependencias. Sin integración de banca, factura fiscal, devolución parcial ni modificación de permisos clínicos D69.

## Comprobaciones

El avance inicial quedó registrado en TESTING.md: 112/114 global por aserción antigua de catálogo fijo y repetición específica 20/20 tras corregirla. Nuevos módulos: 18/18 específicas iniciales. Primera pasada completa ampliada: 123/125, con fallo del bootstrap aislado y su grupo padre por faltar nuevas tablas en el esquema de prueba. Fixture actualizado a catorce migraciones; comprobación global final **125/125**, lint/tipos/build aprobados. Formato y compilación/lint web posteriores a los ajustes visuales aprobados.

Chrome seleccionado **3/3 en 2.8 min**, con repetición avanzada posterior al banner del propietario documentada en TESTING.md. Catorce vistas × siete anchuras = **98 combinaciones**, **31 superficies axe**, teclado, filtros, publicación moderada, historial privado, contenido explícito, XML/PDF y 31 capturas. Se corrigieron selector QA ambiguo, filtros asíncronos visualmente incorrectos y banner del propietario; no se suman repeticiones como casos únicos. No es regresión Chrome completa de todas las fases ni prueba de seguridad integral. [Evidencias y límites](evidence/phase-10/README.md).
