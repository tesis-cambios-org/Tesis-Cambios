# Plan por fases y dependencias

Numeración de ejecución 0–12 según solicitud. Las siete etapas académicas del DOCX se descomponen en estas fases sin cambiar su alcance funcional. Sin fechas de entrega inventadas: estimar tras elegir arquitectura y validar catálogo/políticas.

| Fase | Entrega delimitada | Dependencias / aceptación |
|---|---|---|
| 0. Análisis | Fuentes, diagnóstico, 40 interfaces clasificadas, requisitos, permisos, modelo conceptual, arquitectura, riesgos y plan | Completada; alternativa A aprobada el 12/12/2026 |
| 1. Base | Configuración, tokens/DM Sans, UI y layouts, rutas base, errores, contratos/adaptadores, entorno e instrucciones | Arquitectura aprobada; build/lint/tipos y verificación visual. Detenerse al entregar |
| 2. Público | Inicio, hero dinámico, servicios/detalle, equipo sticky/perfiles, nosotros, opiniones/contacto/footer, SEO básico | Base visual estable; recursos locales y marcadores honestos |
| 3. Autenticación | Registro/verificación/recuperación, sesión, RBAC y rutas protegidas | API/DB/correo dev; autenticación real o límite explícito si falta infraestructura |
| 4. Propietario | Perfil, mascotas, lectura clínica/prevención/documentos, notificaciones y pagos | Identidad; mostrar vacío/pendiente cuando clínica/caja aún no generan registros; no inventar operaciones |
| 5. Citas | Disponibilidad, solicitudes, reserva temporal, estados, propuestas/cancelación y avisos | Mascotas; horarios/servicios mínimos centralizados, políticas cerradas y pruebas concurrentes |
| 6. Clínica | Agenda, expediente, consulta, diagnóstico, prevención, receta, exámenes y solicitudes de consumo/despacho | Citas; catálogo clínico mínimo, permisos por paciente, auditoría; no descontar al prescribir |
| 7. Administración base | Personal, especialidades, propietarios/mascotas, horarios, servicios/precios, categorías/productos/proveedores | RBAC; sustituye gestión provisional de catálogos por CRUD autorizado |
| 8. Inventario | Lotes, entradas, movimientos/consumo, FEFO, alertas y ajustes | Productos/unidades; disponibilidad consumida una vez, no negativos ni vencidos |
| 9. Caja | Apertura/cierre, cobro por código, parcial/sin cita/mixto, pago, comprobante, stock y anulación | Clínica/catálogos/inventario; atomicidad, idempotencia, sin cobro duplicado |
| 10. Administración avanzada | Supervisión, contenido, moderación/quejas, reportes y exportaciones | Completada/verificada el 14/12/2026; D94–D98 y PHASE_10.md. Detenerse antes de fase 11 hasta nueva continuación tras entregar |
| 11. Integración | Flujo completo, concurrencia, errores, responsive, accesibilidad, rendimiento y seguridad | Completada/verificada 15/12/2026, D99–D101: global 125/125 y 58 casos Chrome en varias pasadas; límites en PHASE_11.md. Detenerse antes de fase 12 |
| 12. Entrega | Entornos, build, instalación, arquitectura/módulos, datos y cuentas demo, backup/restauración y guía de despliegue | Completada/verificada 15/12/2026, D102–D104: instalación limpia/build, guías y recuperación lógica local; global 125/125. Sin despliegue/publicación externos |

## Resolución de dependencias adelantadas

Las fases 2/5/6 necesitan catálogos cuyo CRUD se construye en fase 7. Mantener contratos estables y, cuando exista DB, datos semilla versionados y centralizados, con carácter demostrativo. Horarios definitivos editables vendrán en fase 7, pero la agenda de fase 5 debe usar el mismo modelo. No duplicar listas de servicios/precios por componente.

En fase 4 se preparan vistas y contratos de historia, pagos y notificaciones; los datos reales se generan en fases 5/6/9. Valoraciones elegibles requieren consultas completadas: mantener la vista vacía hasta contar con ellas o con fixtures ficticios identificados; moderación completa en fase 10. Exámenes tardíos y consumo clínico no deben quedar acoplados al cierre de caja.

## Cierre de cada fase

Revisar cambios, compilar, lint, tipos, pruebas disponibles pertinentes; navegación/acciones, carga/error/vacío, permisos, responsive y no regresión. Registrar resultados reales y no ejecutados. Actualizar README/PROGRESS/DECISIONS/TESTING/KNOWN_ISSUES. Entrega: fase, implementaciones, mejoras visuales, cambios técnicos, validaciones, limitaciones, estado general y siguiente paso.
