# Inventario y clasificación de interfaces

40 HTML revisados estáticamente. «Reutilizable» se refiere a composición y contenido estructural, no a copiar el HTML ni a que la funcionalidad esté terminada. Todas las pantallas necesitarán rutas y componentes reales. Identificadores corresponden a nombres de carpetas de `sources/stitch_veterinaria_el_flaco_ui_ux/`; rutas exactas y hashes en REFERENCE_AUDIT.json.

| Referencia | Clasificación | Conservar / cambiar | Fase |
|---|---|---|---|
| P01 principal | Requiere reorganización | Identidad, hero, servicios y fotografía; reconstruir equipo sticky, navegación y estados | 2 |
| P01 estados del hero y equipo | Reutilizable | Referencia de estados; integrar en componentes, no publicar como ruta | 1–2 |
| P01 principal móvil | Requiere reorganización | Unificar con principal responsive y comprobar 360/390 px | 2 |
| P02 servicios | Requiere ajustes menores | Filtros y catálogo; fuente de datos única | 2 |
| P03 detalle de servicio | Requiere ajustes menores | Jerarquía abierta; contenido parametrizado y tarifas demostrativas | 2 |
| P04 directorio veterinario | Requiere ajustes menores | Directorio filtrable; no sustituye scrollytelling del inicio | 2 |
| P05 perfil veterinario | Requiere ajustes menores | Perfil, servicios y disponibilidad; datos profesionales por confirmar | 2 |
| P06 nosotros | Requiere ajustes menores | Estructura editorial; misión/visión requieren validación institucional | 2 |
| P07 contacto | Reutilizable | Dirección, ubicación, teléfono y correo; conservar restricción sin mapa/formulario | 2 |
| A01 iniciar sesión | Requiere ajustes menores | Formulario y mostrar contraseña; añadir errores, bloqueo y expiración de sesión | 3 |
| A02 registro propietario | Requiere ajustes menores | Nombres, apellidos, fecha de nacimiento y términos; validación y estado pendiente | 3 |
| A03 verificación correo | Requiere ajustes menores | Código; expiración, reenvío limitado y correo dinámico | 3 |
| A04 cuenta verificada | Reutilizable | Confirmación solo tras respuesta real; redirección segura | 3 |
| A05 recuperación contraseña | Requiere ajustes menores | Formulario; respuesta uniforme y enlace temporal | 3 |
| A06 restablecimiento contraseña | Requiere ajustes menores | Confirmar contraseña; token inválido/expirado y política validada | 3 |
| A07 contraseña actualizada | Reutilizable | Estado final después de actualización efectiva | 3 |
| C01 inicio propietario | Requiere ajustes menores | Continuidad del portal, próximas citas y recordatorios; estados vacíos | 4 |
| C02 mis mascotas | Requiere ajustes menores | Tarjetas de entidades; filtros multiespecie y estado inactivo | 4 |
| C03 registro/edición mascota | Requiere reorganización | Agrupación y especies; separar fecha/edad aproximada y peso reportado; completar edición | 4 |
| C05 perfil mascota | Requiere reorganización | Tabs clínicas de lectura; historia paginada, resultados autorizados y vacunas coherentes | 4 |
| C13–C18 solicitud cita | Requiere reconstrucción | Mantener pasos; estado único del formulario, cuatro urgencias, disponibilidad y revisión real | 5 |
| C19–C23 gestión citas | Requiere reorganización | Listado y estados; acciones con límite de 24 h y propuesta aceptada/rechazada | 5 |
| C24–C25 valoraciones/quejas | Requiere reorganización | Separar procesos; una valoración por consulta, publicación moderada y seguimiento | 4/10 |
| C28 notificaciones | Requiere ajustes menores | Lista y categorías; lectura persistida y enlaces a registros autorizados | 4–5 |
| C29 perfil propietario | Requiere ajustes menores | Datos y preferencias; cambios de correo con reverificación y carga validada | 4 |
| V01 dashboard médico | Requiere reorganización | Resumen y accesos; reemplazar horarios/contadores y completar indicadores personales | 6 |
| V02 agenda y citas | Requiere reconstrucción | Filtros; calendario diario/semanal/mensual, horas correctas, rechazo y propuesta real | 6 |
| V03 pacientes/expedientes | Requiere reorganización | Directorio y resumen; autorización por paciente y expediente detallado | 6 |
| V04 consulta médica | Requiere reconstrucción | Áreas de antecedentes y registro; borradores, diagnóstico normalizado, recetas completas, consumo y auditoría | 6 |
| V05 herramientas clínicas | No corresponde al alcance | Calculadora de dosis/constantes no exigida; excluir de rutas y dependencias base | — |
| K01 apertura/cierre caja | Requiere reconstrucción | Resumen y arqueo; falta apertura real, separación de métodos y cierre persistido | 9 |
| K02 POS | Requiere reconstrucción | Composición catálogo/ticket; búsqueda por código, compra parcial, cantidades, venta sin cita y transacción | 9 |
| K03 despacho recetas | Requiere reconstrucción | Lista de entrega; cantidades parciales, lotes y prevención de doble salida | 8–9 |
| K04 historial/comprobantes | Requiere reorganización | Tabla y detalle; seleccionar registro, filtrar, imprimir/descargar y anular con autorización | 9 |
| D01 dashboard administrativo | Requiere ajustes menores | Indicadores sobrios; consultas agregadas consistentes y acceso a supervisión | 10 |
| D02 usuarios/personal | Requiere reorganización | Tabla por roles; formularios de alta/edición, activación, horarios y permisos | 7 |
| D03 servicios/precios | Requiere reorganización | Catálogo; corregir duraciones, precios únicos e historial de tarifas | 7 |
| D04 farmacia/inventario | Requiere reorganización | Resumen y alertas; separar producto de lote, agregar reposición/movimientos/proveedores | 7–8 |
| D05 reportes/estadísticas | Requiere reorganización | Resúmenes y tablas; ampliar reportes, filtros, exportaciones y conciliación | 10 |
| D06 configuración | Requiere reorganización | Parámetros; distinguir anticipación, cancelación, expiración y umbrales; guardar con auditoría | 7/10 |

## Pantallas o estados pendientes de crear

No necesariamente una ruta por cada punto; pueden ser pestañas, diálogos o vistas de detalle según el flujo. La presencia de un botón o un panel parcial no cuenta como cobertura completa.

| Grupo | Faltantes respecto al DOCX y solicitud | Fase |
|---|---|---|
| Transversal | 403, 404, sesión vencida, error recuperable, carga, vacío, confirmación y cambios sin guardar | 1/3 y cada módulo |
| Público | Términos/privacidad con texto validado; footer con horarios y redes confirmadas | 2–3 |
| Cuentas | Activación de personal, invitación vencida, correo no verificado y límites de reenvío | 3/7 |
| Propietario | Historial de pagos/comprobante; edición y desactivación; evolución de peso, desparasitación y documentos privados | 4 |
| Citas | Detalle con historial; rechazo con motivo, cancelación tardía/contacto, reserva vencida; respuesta a propuesta | 5 |
| Clínica | Calendarios día/semana/mes, examen/resultados posteriores, vacunación/desparasitación, corrección auditada, solicitud farmacia y consumo | 6 |
| Administración base | CRUD especialidades, horarios/ausencias, propietarios/mascotas, proveedores/categorías/productos, tarifas y versiones | 7 |
| Inventario | Detalle de lotes; entrada/reposición; kardex; ajuste justificado; vencimientos y solicitud de despacho parcial | 8 |
| Caja | Apertura real; búsqueda por código; venta independiente; quitar/modificar cantidades; pago insuficiente; comprobante; anulación/reversión | 9 |
| Supervisión | Citas, ventas, turnos/cierres, consultas sin cobro, moderación y quejas con respuestas/estados | 10 |
| Reportes | Diagnósticos/especie, vacunas, prescritos frente a vendidos, inventario, caja/diferencias, PDF/Excel y filtros | 10 |

## Componentes repetidos

PortalHeader, OwnerHeader, PublicFooter, PageBanner, HeroCarousel, VetStory, OperationalShell, Sidebar, PageHeading, Button, FormField, Select, Tabs, StatusBadge, DataTable, Filters, Pagination, Dialog, ConfirmDialog, Toast/Alert, FileUpload, EmptyState, LoadingState y ErrorState. Los módulos conservarán componentes específicos (PetCard, AppointmentSummary, PrescriptionLines, SaleTicket). No crear una abstracción global para cada bloque único.
