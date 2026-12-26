# Fase 8 — Farmacia e inventario

Estado: completada/verificada el 14/12/2026, America/Managua (D86); implementación iniciada el 13/12/2026. Autorización D81; cantidades, vencimientos y correcciones aprobados en D82–D84. Detenerse antes de fase 9 hasta nueva continuación tras esta entrega.

Alcance: existencias físicas y aptas, lotes, reposición, movimientos, ajustes/reversión, FEFO, alertas configuradas por producto, solicitudes de farmacia y consumo clínico confirmado. DOCX §5/6, solicitud fase 8, RF-16–19 y RN-06/07/12. Receta, consumo y venta conservan registros distintos.

Roles: administración gestiona inventario; veterinario consulta disponibilidad y confirma consumos propios; cajero consulta disponibilidad y solicitudes con identificación mínima necesaria. No se concede expediente clínico universal. Cobro, entrega comercial, caja y devoluciones siguen en fase 9.

Reglas aprobadas: hasta tres decimales de la unidad base, sin conversiones; perecederos requieren lote/vencimiento; fecha válida hasta terminar el día local; FEFO apto; ajustes con motivo y reversión conservando el original. Solicitud de consumo sin reserva; confirmación única y revalidación transaccional. Sin stock ni precios de demostración precargados.

## Recorridos implementados

- Administración: `/administracion/inventario` consulta existencia física, apta, bloqueada y vencida, filtros/umbrales y acceso a reposición. `/lotes` y `/movimientos` bajo esa ruta permiten reponer un lote, bloquear/habilitar, ajustar y revertir. Proveedor, precio de compra y referencia de la entrada opcionales; no cambian tarifas del catálogo.
- Veterinario: `/veterinario/inventario` muestra disponibilidad y lotes; `/consumos` lista únicamente solicitudes propias. Desde la consulta, «Registrar consumo de insumos (otra pestaña)» preserva la pantalla clínica mientras se preparan insumos por producto/unidad explícitos. Se guarda pendiente, se confirma el uso efectivo o se cancela sin salida. No se infieren productos, dosis o unidades de una receta.
- Cajero: `/caja/inventario` permite consultar productos/lotes; `/solicitudes` muestra código de cita, identificación mínima y receta solicitada por el responsable. Sin notas internas, diagnósticos o expediente completo. No hay botón que simule entrega, venta o pago.

Alertas calculadas al consultar: sin existencia apta, saldo apto en el mínimo o por debajo, cantidades vencidas y lotes positivos próximos a vencer según los días configurados. Umbral vacío significa no configurado. Un lote puede estar bloqueado y vencido; esos indicadores se superponen y no se suman para conciliar el físico. Vencimiento no elimina automáticamente existencia física: la baja requiere un ajuste confirmado.

La clasificación de perecedero se conserva tras el primer lote; unidad base siempre inmutable. Lote conserva código, unidad y vencimiento originales. Una corrección se registra mediante movimientos compensatorios y lote correcto, sin reescribir historia. Las entradas registradas con fecha ya pasada quedan vencidas y no aptas. Habilitar un lote no cambia su vencimiento ni reactiva el producto.

El motivo y las versiones protegen cambios; conflictos se muestran sin vaciar el formulario. Clave idempotente estable al reintentar el mismo contenido. Confirmación de consumo única también con claves distintas. Una reversión completa conserva el original y sus lotes: si resta más de lo disponible se rechaza; si reincorpora unidades a un lote vencido/bloqueado, permanecen fuera de la disponibilidad apta.

## Integridad y límites

Cantidades de entrada positivas de 0.001 a 1000000 unidades por línea/evento, precisión de tres decimales, sin notación científica o separadores de miles. Es un límite técnico del prototipo, no una pauta clínica. Para cantidades más pequeñas se debe elegir una unidad base adecuada en otro producto; no hay conversión automática. Aritmética exacta mediante milésimas enteras y PostgreSQL decimal.

Saldo derivado de movimientos, restricción de no negativos y validación de lote/unidad en DB. Transacciones compartidas con administración/clínica para revalidar estado de producto, responsable y FEFO; auditoría de eventos, instantáneas históricas y ledger de reintentos. Sin endpoint de borrado de lotes, movimientos o solicitudes confirmadas. El worker de recordatorios clínicos conserva su separación.

SMTP externo, políticas/retención, respaldo/restauración y despliegue siguen pendientes. Alertas de esta fase son lecturas operativas, no envíos programados externos. Cobros, despacho comercial, ventas, devoluciones y comprobantes se construyen en fase 9. No se garantiza rendimiento de producción ni conformidad WCAG por compilar o ejecutar axe.

Referencia visual D04: sidebar, filtros, tabla por producto/lote y estados; K03: identificación y prescripción necesarias para farmacia. Se reutilizan componentes locales y el sistema de diseño. No se trasladan contadores, precios, nombres, umbral fijo de 30 días ni estados pagado/entregado de las plantillas archivadas. Capturas de QA en [evidencias](evidence/phase-8/README.md).

Migración 010 aplicada en dev/test; tablas y permisos descritos en DATA_MODEL.md. Comprobación global aprobada con 85/85 contratos/API; once específicas repetidas tras indicar producto inactivo en lotes y comprobar reversión de bajas vencidas. Tipos/lint/build y formato aprobados. Chrome seleccionado 6/6 en 5.9 min: inventario conectado, responsive y texto ampliado, más regresiones de administración, acceso y clínica. Barrido de 77 combinaciones y axe en 25 superficies. Repetición del barrido 1/1 en 5.5 min para capturas de diálogos al área visible; dieciséis capturas inspeccionadas. El último ajuste oculta preparar consumo al consultar una atención sin permiso de edición; servidor ya rechazaba ese acceso. ESLint y compilación web con tipos aprobados después del ajuste; recorrido conectado repetido 1/1 en 1.1 min tras recuperar PostgreSQL. Las repeticiones no son casos únicos adicionales. Desarrollo en 3001/5173 disponible, DB `ready`; QA detenido. Consultar TESTING.md para resultados intermedios y límites.
