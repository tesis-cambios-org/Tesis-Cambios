# Registro de avance

Actualizado: 15/12/2026, America/Managua.

## Fase actual

Actualización posterior D105–D106 completada: documentación de tecnologías en TECHNOLOGIES.md/docx y publicación de prototipo de pruebas en https://el-flaco-prototipo.motopro-restaurado.workers.dev. Interfaz estática permanente, API remota no conectada (503 explícito), sin servicios de pago ni simulación de sesiones/negocio. Cuatro cuentas solicitadas en base aislada el_flaco_demo, API 3002/web 5180; credenciales privadas en .local, no en código público. Inicialización/repetición aprobadas, 4 logins/16 permisos, Worker 4/4, Chrome 35 combinaciones públicas y repetición final 4/4 paneles locales. Lint/formato específicos aprobados; sin cambiar stack, migraciones, lockfile ni dev/test. Ver CLOUDFLARE.md/TESTING.md para alcance, versiones y límites.

Fases 0–12 completadas dentro del alcance académico al 15/12/2026 (D102–D104). Entrega de instalación/entornos, arquitectura/módulos, guía por rol, datos ficticios y despliegue futuro en PHASE_12.md/OPERATIONS.md. Instalación limpia y build aprobados, lockfile idéntico y 72 archivos web iguales byte a byte. Recuperación local: 52 tablas/2,296 filas coincidentes, binarios/JSON/decimales, 14 migraciones/checksums y 599 restricciones; API compilada sobre destino y migraciones repetibles sobre base vacía sin cuentas. Tres bases temporales eliminadas tras éxito. Global final 125/125, lint/tipos/build/formato aprobados. Sin UI nueva ni repetición Chrome en esta fase. No se desplegó, publicó externamente ni promovió cuenta real.

## Integración y entregas anteriores

Fase 11 completada/verificada (D99–D101). Comprobación global inicial/final **125/125**, lint/tipos/build aprobados; QA/lanzador/formato posteriores aprobados. **58 casos Chrome cubiertos en varias ejecuciones**: 42 iniciales, 15/15 en 2.1 min y propietario final 2/2 en 4.2 min, sin sumar repeticiones. Primera ejecución interrumpida, dos fixtures de QA corregidos; repetición del propietario bloqueada por interrupción de consola de PostgreSQL, recuperado antes de aprobar. No se afirma una sola pasada 58/58. Ruta de pagos conectada, preparador retirado, entrada JS 3% menor, ocho capturas inspeccionadas y arranque Windows en consola oculta independiente. Detalles y límites en PHASE_11.md/TESTING.md. Fase 12 autorizada posteriormente por D102 y cerrada en D104.

Fase 10 completada: comprobación global `npm.cmd run check` con **125/125 contratos/API**, lint, tipos y compilación aprobados. Chrome seleccionado **3/3 en 2.8 min**; 98 combinaciones de vista/anchura y 31 superficies axe sin incidencias detectadas. Capturas, Excel XML/PDF y repeticiones posteriores documentados en TESTING.md y evidencias; no se confunden con la regresión completa de todas las fases.

Fases 0–11 completadas. Fase 10 (D93–D98): valoraciones moderadas, quejas privadas, dashboard, reportes y publicación expresa de textos verificados; migraciones 013/014 en dev/test. La espera anterior a fase 11 se cumplió mediante D99 y la integración cerró el 15/12/2026. La espera anterior a fase 12 se cumplió posteriormente mediante D102.

Fase 9: migraciones 011/012 en dev/test, sin datos comerciales precargados. Caja por cajero, cotización/cobro/FEFO atómicos, despacho separado, recibo histórico propio y anulación administrativa conectados. Comprobación global 101/101; específicas finales 35/35, lint/tipos/build/formato aprobados. Chrome: tres regresiones antes de interrumpir un selector QA; cuatro pendientes aprobados después, con siete casos seleccionados cubiertos en varias pasadas. Dos repeticiones comerciales 2/2 para corregir separación/importes y contenedor del propietario; última 2/2 en 2.7 min. No una regresión completa 7/7. Setenta combinaciones, axe en 23 superficies, 26 capturas finales inspeccionadas y PDF de prueba de una página. Ver PHASE_9.md y TESTING.md.

Fase 8: migración 010 en dev/test; existencias físicas/aptas, lotes/FEFO, reposiciones, ajustes/reversión auditada, alertas y consumo clínico propio confirmado una sola vez. Solicitudes de farmacia con lectura mínima para caja, sin cobro ni entrega comercial. Comprobación global 85/85; once pruebas específicas repetidas tras ajustes finales de lotes. Tipos/lint/build y formato aprobados. Chrome seleccionado 6/6; repetición responsive 1/1 para capturas y recorrido conectado final 1/1 después del ajuste visual de permisos. Son repeticiones, no ocho casos distintos. Barrido de 77 combinaciones, axe en 25 superficies y dieciséis capturas finales inspeccionadas. Dos intentos finales interrumpidos por disponibilidad/consola de PostgreSQL, resueltos reiniciando el clúster existente sin recrear datos. Ver PHASE_8.md y TESTING.md.

Fase 7: migración 009 en dev/test; directorios, mascotas, horarios/ausencias, seis catálogos, invitaciones verificadas y auditoría. Bootstrap inicial preparado sin promover ninguna cuenta del usuario. Comprobación global 74/74, lint/tipos/build y formato aprobados. Regresión Chrome 33/36; tres incidencias de QA corregidas y pasada específica final 8/8 en 9.4 min. Dos carreras entre módulos reproducidas y corregidas (D79). Trece capturas finales inspeccionadas, 91 combinaciones administrativas y axe en 28 superficies. Ver PHASE_7.md y TESTING.md.

Fase 6: migraciones 007/008 en dev/test; panel/calendario, pacientes/expedientes, consulta/correcciones, receta, prevención, exámenes privados, publicaciones y solicitud de farmacia. Comprobación global 58/58; 9/9 clínicas repetidas con identificación de mascota; tipos/lint/formato/build finales aprobados. Regresión general 42 aprobados y un fallo de selector QA, corregido; repetición final de citas/clínica 3/3 aprobada. No una sola pasada 43/43. Trece capturas inspeccionadas y PDF en evidencias. Ver PHASE_6.md y TESTING.md.

## Completado

- Leída la solicitud y extraído todo el texto del DOCX, incluidas tablas.
- Archivadas sin modificar las 40 plantillas y documento visual del ZIP.
- Revisados contenido, configuración, estilos y scripts; inventario estático reproducible con hashes y trazabilidad.
- Identificada DM Sans, configuración cromática común, dependencia de CDN y ausencia de datos persistidos.
- Clasificadas interfaces y faltantes; detectadas diferencias de horarios, precios, urgencias, despacho y alcance.
- Documentados requisitos, RN-01–13, roles, entidades, flujo, riesgos, alternativas y plan de desarrollo.
- Creadas instrucciones permanentes y registros de pruebas/decisiones/limitaciones.
- Configurados workspaces frontend/API/contratos, TypeScript estricto, lint, formato, lockfile y ejemplos de entorno.
- Implementados tokens, DM Sans/Lucide locales con licencias, componentes, tres layouts, navegación y vistas de referencia sin sesiones ficticias.
- Implementados endpoint de salud, errores normalizados y adaptadores de servicio separados de la presentación.
- Corregidos contraste de enlaces, límites de foco modal y visibilidad responsive del menú durante QA.
- Verificadas compilación, formato, tipos, lint, 7 pruebas de contratos/API y 10 pruebas de navegador; revisadas capturas finales.
- Implementado inicio público completo con hero dinámico, servicios, equipo sticky, presentación institucional, opiniones demo y contacto restringido a cuatro datos.
- Implementados catálogo y detalles de seis servicios, directorio y cuatro perfiles, filtros por categoría/área y relaciones entre servicios/profesionales.
- Generadas e inspeccionadas nueve imágenes ilustrativas locales; preparadas 18 variantes WebP y recurso social, con prompts y hashes documentados.
- Reconstruido el equipo con progreso reversible, controles, liberación natural y alternativas estáticas en móvil, ventanas bajas y movimiento reducido.
- Incorporados metadatos por ruta, Open Graph/noindex y estado explícito de agenda no disponible sin reservas simuladas.
- Corregidos reflujo de texto ampliado, proporciones de imágenes y pausa por foco; superadas 21 pruebas finales de navegador y guardadas capturas de fase 2.
- Preparado PostgreSQL 18 local independiente, con bases/roles/secretos dev y test separados y tres migraciones versionadas; servicio existente de 5432 preservado.
- Implementados registro de propietario, validación compartida, aceptación versionada, verificación de un solo uso, recuperación y cierre de sesiones anteriores.
- Integrados Better Auth/Argon2id, cookies HttpOnly, permisos de cuatro roles en API/DB y revocación auditada por cambios de identidad.
- Implementados formularios accesibles, rutas protegidas, entradas mínimas de rol y gestión de sesiones propias, con adaptación móvil y cierre entre pestañas.
- Configurado buzón local sin envío externo; preparado SMTP, todavía sin entrega comprobada ni políticas institucionales definitivas.
- Implementados inicio y perfil del propietario, registro/edición de múltiples mascotas, búsqueda por nombre/especie/estado y paginación.
- Incorporadas fotografía privada normalizada, edad aproximada fechada y desactivación/reactivación sin eliminar información.
- Protegidas las operaciones por sesión/rol/dueño, con versiones para evitar sobrescrituras e idempotencia al registrar.
- Confirmados cambios, auditoría y notificaciones internas en transacciones reales; lectura individual/todas y filtro sin leer.
- Preparadas lecturas clínicas, prevención, recetas, exámenes, citas y pagos como integración pendiente, sin datos ficticios de atención.
- Verificados 27 contratos/API, 29 casos previos en regresión y 7/7 del propietario en la última pasada; capturas finales y límites documentados.
- Implementados catálogo demostrativo de agenda sin precios, disponibilidad por médico/mascota, días/descansos/ausencias, selección y solicitud con código único estable.
- Añadidos reserva temporal, confirmación/rechazo justificado, cambio con reconfirmación, propuesta médica y aceptación/conservación del original, cancelación y vencimiento auditado.
- Protegidas las reservas con transacciones, versiones, claves idempotentes y unicidad médico/hora y mascota/hora en DB; desactivar mascotas conserva citas sin cancelarlas.
- Integrados avisos internos, correo en outbox capturado localmente y recordatorios; revisión de solicitudes limitada al veterinario asignado, sin adelantar clínica.
- Superadas 46 pruebas de contratos/API; regresión Chrome con 38 aprobados y los tres casos de QA corregidos aprobados en pasada específica 3/3. Diez capturas finales inspeccionadas, 35 combinaciones de citas/anchura y axe/teclado documentados.

## Funcionalidad real y simulada

Real en fase 7: administración con directorios de personal, propietarios y mascotas; alta de mascotas para dueño verificado; horarios, ausencias, servicios y especialidades; seis catálogos operativos; auditoría y claves idempotentes/versiones. Incorporación mediante invitación, aceptación con correo verificado y revocación de sesiones. Bootstrap inicial local preparado, sin promover ninguna cuenta del usuario. Precios opcionales C$/NIO, unidad base sin conversiones y umbrales de producto sin movimientos de stock todavía. Cambios incompatibles con atenciones vigentes bloqueados; mascota desactivada conserva citas/historia. Administración no lee ni modifica contenido clínico ni publica automáticamente el catálogo público. Ver PHASE_7.md.

Real en fase 6: consultas ligadas a citas/mascotas, prioridad profesional y contenido clínico, revisiones conservadas, prevención y recetas, resultados/archivos privados posteriores, solicitudes de farmacia pendientes sin stock/venta y publicaciones por sección. Estadísticas propias reales y lecturas publicadas del propietario; promedio de valoraciones no disponible. Datos de QA ficticios, catálogo diagnóstico local demostrativo y sin personal predeterminado de desarrollo. V05 excluida. Ver PHASE_6.md.

Real en fase 1: frontend y API separados, contratos, layouts, navegación, componentes de referencia y consulta del endpoint de salud. Detalle en PHASE_1.md. El formulario valida en memoria sin guardar/enviar; la tabla contiene el plan del proyecto; los previews de roles no son sesiones.

Real en fase 2: navegación pública, filtros, rutas de detalle, relaciones, controles de hero, narrativa vinculada al scroll, adaptación accesible y metadatos. El contenido proviene de un adaptador local de demostración; no de una base de datos. Tarifas, personal, imágenes, misión/visión y opiniones no están aprobados como datos institucionales. Contactos desconocidos permanecen pendientes. `/agendar` solo muestra indisponibilidad y selección de referencia en URL, sin escribir ni enviar nada. Detalle en PHASE_2.md.

Las referencias incluyen interacciones DOM: menús, filtros, pestañas, pasos, cálculo de total/cambio, foto local, marcadores de leído y alertas. Los supuestos guardados, citas registradas, correos enviados, cobros, cierres y despachos son demostraciones visuales sin backend. No se convierten en funciones reales por estar archivadas.

Real en fase 3: cuentas y sesiones en DB; verificación/recuperación con enlaces locales, autorización de entrada por rol y revocación limitada al dueño de cada sesión. El registro público crea propietarios; las cuentas de personal solo existen como fixtures de QA en `_test`. `/base/*` sigue siendo preview. Las entradas reales no presentan mascotas/citas/clínica/caja ficticias. Correo capturado en archivos, sin envío SMTP externo. Datos de prueba únicamente. Detalle en PHASE_3.md.

Real en fase 4: perfil propio, mascotas y fotografías privadas persistidas, versiones/conflictos, desactivación reversible, auditoría y notificaciones de cambios propios. Listas filtradas/paginadas y permisos por dueño también en servidor. Las secciones de historia clínica, vacunas/desparasitación, recetas, exámenes, citas y pagos son superficies de lectura pendientes de sus productores, no historiales reales vacíos. No se creó un registro clínico ni comercial de demostración. Correo verificado permanece de solo lectura en perfil. Detalle en PHASE_4.md.

Real en fase 5: solicitudes/citas/ocupación y propuestas en DB, permisos por dueño/médico asignado, estados y eventos con instantánea, avisos internos y cola de correo local recuperable. El catálogo de seis servicios sigue siendo demostrativo y no incluye precios; cuentas y asignaciones de personal de QA solo en `_test`. Desarrollo sin personal habilitado muestra vacío real. El registro público no crea veterinarios y los retratos públicos no son cuentas. Clínica y pagos continúan pendientes; no se generaron atenciones, diagnósticos ni cobros ficticios. Detalle en PHASE_5.md.

## Verificación

Fase 0: inventario de 40/40 HTML y lectura completa de fuentes. Fase 1: `npm.cmd run check` y `npm.cmd run format:check` superados en la pasada final. 7/7 pruebas de contratos/API y 10/10 pruebas Playwright con Chrome; 56 combinaciones de ruta/anchura y 18 rutas secundarias. Axe sin incidencias en las superficies revisadas y capturas de base escritorio/móvil, inicio y panel veterinario inspeccionadas. Detalle, fallos intermedios resueltos y límites en TESTING.md.

Fase 2: comprobación global y formato superados, 7/7 contratos/API y 21/21 Playwright (pasada final 2.1 min). Portal público: 16 rutas × 7 anchuras = 112 combinaciones, además de las 56 de base. Verificados filtros/selección sin reserva, hero estable, sticky reversible, móvil, ventanas de 600/500 px de alto, preferencia de movimiento y fuente ampliada al 200 %. Axe sin incidencias en las superficies revisadas. Recursos locales sin solicitudes externas en el flujo público, hashes de 18 variantes correctos y 40 HTML de referencia intactos. Evidencia y límites en TESTING.md.

Fase 3: `check` y formato superados; 18/18 contratos/API y 29/29 Playwright en 4.2 min, con flujos reales de registro/verificación/recuperación/sesiones y regresión de fases anteriores. Siete capturas revisadas en `docs/evidence/phase-3`. Axe y siete anchuras comprobados en las superficies documentadas; 40/40 fuentes originales intactas, bundle sin secreto/URL DB y auditoría de producción sin vulnerabilidades conocidas. Salud de desarrollo 200, fase 3, DB `ready`. Límites y fallos intermedios resueltos en TESTING.md. Servidores QA 3101/4173 detenidos por Playwright.

Fase 4: comprobación global y formato superados, 27/27 contratos/API. Los 29 casos anteriores pasaron en la regresión general; el portal del propietario terminó 7/7 en la última pasada específica (3.7 min), tras corregir un recorrido de QA de cambio de cuenta. No se afirma una sola pasada 36/36. Verificados 91 pares ruta/anchura del propietario, axe, errores, permisos, persistencia e imágenes; diez capturas finales en `docs/evidence/phase-4`. Desarrollo 200, fase 4, DB `ready`, sin secretos de servidor en el bundle ni alteración de las 40 fuentes. Detalles, incidencias y límites en TESTING.md.

Fase 5: `check` superado, 46/46 contratos/API, lint/tipos/build y formato. Regresión de 41 casos en 6.0 min: 38 aprobados y tres fallos de QA (esperas de animación y expectativa antigua de citas pendientes); corregidos y repetidos 3/3 en 45.2 s. No se declara una sola pasada 41/41. Los cinco casos de citas pasaron en la regresión: 35 combinaciones de pantalla/anchura, diez superficies con axe y diez capturas finales inspeccionadas en `docs/evidence/phase-5`. Tipos/lint de los ajustes de QA también superados. Cero vulnerabilidades de producción conocidas, 40/40 fuentes intactas, bundle sin secretos DB/Better Auth y enlaces locales correctos. API de desarrollo 200, fase 5, DB `ready`; servidores QA detenidos. Detalles y simulaciones en TESTING.md.

Verificación final de fase 6: 40/40 fuentes HTML originales intactas; 22 archivos de texto del bundle sin valores secretos de los entornos API; 24 documentos y 86 enlaces locales sin faltantes. Desarrollo 3001/5173 activo, salud fase 6 con PostgreSQL `ready`; puertos QA 3101/4173 comprobados detenidos. No hubo publicaciones, despliegues, commits/push ni correo externo.

## Siguiente paso

No hay una nueva fase inferida: la entrega académica 0–12 está cerrada y la solicitud posterior D105–D106 también se entregó. Producción requiere autorización y validación institucional/operativa conforme a OPERATIONS.md; no iniciar despliegue por una continuación genérica. Mantener D94–D100, D88–D90, D82–D84, D69 y la separación receta/consumo/venta, sin ampliar V05. Sin despliegue, publicación externa, push ni correo externo autorizados.

Administración se revisa en `http://127.0.0.1:5173/administracion`; registrar/verificar una cuenta propia y ejecutar el bootstrap según PHASE_7.md antes de crear mascotas/atenciones en esa cuenta. No se creó un administrador institucional ni contraseña predeterminada. Las altas posteriores usan invitaciones; habilitar expresamente horario/servicios de cada veterinario. Clínica en `/veterinario`, publicaciones del propietario desde cada mascota; opiniones/quejas en `/propietario/opiniones`. QA usa cuentas aisladas. Correo capturado consultable con `mail:read` según README. Desarrollo conserva 3001/5173 y PostgreSQL propio 55432; estado final de salud/puertos en TESTING.md. No hay despliegues, publicaciones externas, commits, push ni envío externo de mensajes.
