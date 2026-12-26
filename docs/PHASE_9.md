# Fase 9 — Caja y ventas

Estado: completada/verificada el 14/12/2026 (D92), America/Managua. Autorización D87; políticas confirmadas D88–D90 e implementación D91. Detenerse antes de fase 10 hasta nueva continuación tras esta entrega.

## Alcance y fuentes

Solicitud original, fase 9; DOCX §6/7, RF-19–22 y comprobantes propios de RF-21. Apertura/cierre, consultas pendientes de cobro y recuperación por código, POS de servicios/productos/mixto con o sin cita, pago registrado presencialmente, comprobante interno, historial y anulación administrativa auditada. Sin banca, facturación fiscal ni publicación. K01/K02/K03/K04 son referencias visuales; importes y registros de sus ejemplos no son tarifas ni ventas reales.

## Integración implementada y verificada

- React/Vite, Fastify, PostgreSQL y contratos compartidos conservados. Migraciones 011/012 aplicadas en dev/test sin cambiar 001–010 ni reescribir 011 al reforzar integridad.
- Importes decimales como texto y cálculos en centavos enteros. Redondeo por línea mitad hacia arriba, con milésimas exactas de la unidad base. El servidor recalcula y comprueba el total revisado; no acepta un precio o importe arbitrario del cliente.
- Recuperación por código con propietario, mascota, responsable, servicio, procedimientos, prescripción necesaria y estado comercial; sin diagnóstico, notas internas, resultados ni expediente completo.
- Los procedimientos conservan referencias de servicio/cantidad en la consulta. Leer una versión clínica concreta y revalidarla al confirmar. Conservar códigos, nombres, unidades y precios históricos de cada venta.
- Los medicamentos de la receta son texto clínico y su unidad no implica una equivalencia con productos del catálogo. El cajero selecciona producto/unidad y cantidad realmente entregados; sin conversiones ni sustituciones automáticas. Conservar la solicitud/receta original y registrar el despacho por separado.
- Tarifas opcionales del catálogo: un importe vacío impide cobrar esa línea hasta configurarlo; cero explícito es distinto de precio ausente. Sin tarifas de ejemplo precargadas.
- Venta, pago y movimientos de salida se confirman en una sola transacción idempotente, con revalidación de caja/rol/catálogo/stock/FEFO y protección de cobro duplicado también en DB. Mantener el orden de bloqueos compatible con administración, clínica e inventario.
- Evitar que la reversión administrativa genérica de inventario altere movimientos comerciales al margen de la autorización comercial. El consumo clínico ya confirmado sigue independiente del cobro y no debe volver a descontarse.
- Propietario: lecturas/comprobantes propios por servidor y registro. Cajero: operaciones de su ámbito; administrador: supervisión comercial y anulación, sin heredar acceso clínico completo.

## Políticas confirmadas por el usuario

1. D14: anulación total por administrador en caja original abierta, pago revertido por el mismo medio y motivo; retorno de stock separado mediante ajuste físico auditado. Cajas cerradas/devoluciones parciales fuera de esta propuesta.
2. C$/NIO, redondeo por línea al centavo más cercano con mitad hacia arriba; pago completo por un solo medio, efectivo con cambio. Sin descuentos, impuestos añadidos, crédito ni combinación de medios en esta propuesta.
3. Una caja abierta por cajero, apertura con saldo, cierre con contado y motivo si hay diferencia; alternativa consultada: única caja global.

El usuario respondió «Sí, usar esta política», «Sí, usar esta base» y «Sí, una caja por cajero». Autorizan estas reglas para el prototipo; no confirman tarifas ni datos institucionales. D14 queda resuelta para este alcance.

## Estrategia de verificación

Cantidades fraccionarias y centavos exactos; tarifas vacías/precios cambiados; doble envío con misma clave y claves distintas; cobro concurrente de una atención; competencia venta/consumo/ajuste por stock; vencidos/bloqueados e inactivos; cierre frente a cobro/anulación; permisos y aislamiento por registro; conservación del comprobante y de la receta. Verificar las políticas de anulación después de confirmarlas.

Chrome con datos ficticios y base `_test`: recorrido consulta → cobro/entrega → comprobante → propietario, venta independiente/mixta, apertura/cierre y anulación autorizada. Revisar siete anchuras requeridas, teclado/foco, errores que conservan entrada, estados vacíos, textos extensos y movimiento reducido. Registrar resultados reales; no afirmar pruebas de navegador, seguridad o carga por compilar.

## Rutas y uso

- Cajero: `/caja` abre/cierra y conserva jornadas; `/caja/pendientes` lista consultas finalizadas sin cobro vigente; `/caja/venta` recupera por código o prepara venta independiente; `/caja/ventas` y `/:id` conservan historial/comprobante propio.
- Administrador: `/administracion/caja` y `/ventas` supervisan cajas/ventas. Desde un comprobante pagado solicita anulación con motivo; servidor exige caja original abierta. No permite cobrar como administrador.
- Propietario: `/propietario/pagos` y `/:id` muestran exclusivamente comprobantes asociados a sus atenciones. La ruta API antigua `/owner/records/payments` redirige a la lectura comercial real, sin datos inventados.
- API bajo `/api/v1/{cashier|administrator|owner}/commerce`, con sesión y rol exactos. Ventas y comprobante individual por registro; sesiones para caja/administración; catálogo, pendientes, cotización, apertura/cierre y cobro solo cajero; anulación solo administrador. Todas las acciones POST comprueban origen/cabecera y presupuesto; mutaciones exigen clave idempotente.

La venta conserva un identificador de intento único además de las claves de reintento: enviarlo con claves distintas no repite venta, pago ni stock. La cita tiene una única venta vigente también por índice PostgreSQL. El comprobante conserva nombres, cantidades, precios, responsable y versión clínica; cambiar el catálogo no reescribe la operación. Texto descargable UTF-8 y vista imprimible, siempre sin validez fiscal.

El servicio de la cita y los procedimientos registrados se cobran juntos; cantidades del mismo servicio se agregan. Servicios de una cita proceden del registro clínico, sin edición comercial. Venta independiente permite servicios/productos/mixto, con cliente no asociado; no aparece en un portal particular. Solo consultas finalizadas se recuperan para cobro; el consumo clínico sigue pudiendo confirmarse aparte y no se cobra otra vez como producto entregado.

La solicitud más reciente de farmacia conserva receta y versión originales. El cajero declara despacho total/parcial/no realizado y motivo; vincula producto y cantidad efectiva a una línea recetada. «Total» exige cubrir las líneas, pero no convierte ni compara automáticamente unidades clínicas con unidades del catálogo: la correspondencia y cantidad las verifica la persona. Cada producto se selecciona una vez por venta; no se genera una entrega posterior automáticamente. Tras una anulación, la atención vuelve a pendientes y cualquier nueva venta requiere revisión expresa; el stock de la anterior no retorna solo.

## Integridad y límites

`commerce_session`, `commerce_sale`, `commerce_line`, `commerce_payment`, `commerce_dispatch` y `commerce_void` conservan registros distintos. Venta/pago/salida FEFO se confirman o revierten juntos por transacción. La anulación crea un evento de reversión vinculado al pago original y cambia únicamente el estado comercial; sus importes/medio se derivan del pago inmutable. No modifica recetas, consumos ni movimientos de salida ya efectivos. La reversión genérica de inventario rechaza operaciones de venta en servidor y DB.

Cierre guarda esperado, contado, diferencia y observación; los medios son netos de anulaciones. Si aparece una venta mientras se cuenta, el esperado presentado al cerrar debe coincidir con el actual; de lo contrario se exige revisar. Sesiones cerradas, detalles, pagos, despachos y anulaciones no admiten reescritura; DB comprueba suma de líneas y pago, sesión abierta y coherencia del estado de reversión. No hay endpoint de borrado. La limpieza de QA elimina solo fixtures conocidos en `_test`, como en fases anteriores.

Importe máximo técnico por venta, saldo inicial/contado y efectivo esperado: C$ 99999999.99. Una nueva venta en efectivo que supere ese esperado exige cerrar/conciliar antes de abrir otra caja. Cantidades de producto hasta 1000000 con tres decimales; servicios enteros. No se configura crédito ni se añade impuesto/descuento. Bloqueo compartido con agenda/inventario conserva coherencia; capacidad de producción bajo carga no medida.

Referencias K01/K02/K03/K04: sidebar, jornada, selección de conceptos, pago y comprobante adaptados al sistema local. Desviaciones deliberadas: sin cifras/tarifas de plantilla, banco, factura fiscal, métodos combinados ni retorno automático de existencias. No se copiaron páginas o dependencias CDN.

## Resultado de cierre

Comprobación global aprobada: 101/101 contratos/API, lint/tipos/build. Suite final específica 35/35, repetida tras comprobar que un cambio de nombre/precio del catálogo no altera el recibo anterior; incluye doce migraciones en el bootstrap transaccional revertido. Tipos, compilación web, lint de cambios finales y formato aprobados. No se suman las repeticiones como casos distintos.

Chrome: tres regresiones aprobadas antes de interrumpir un selector QA incorrecto y cuatro casos pendientes aprobados después. Siete casos seleccionados cubiertos en varias ejecuciones, no la suite Chrome completa. Repetición comercial 2/2 en 2.8 min tras separar tarjetas/importes; última repetición 2/2 en 2.7 min tras restaurar el contenedor público de pagos/comprobantes del propietario. Barrido de 70 combinaciones, axe en 23 superficies, teclado/foco, errores con entrada conservada y texto al 200 %. Veintiséis capturas finales inspeccionadas; PDF de impresión de prueba con una página por estructura. Descarga TXT verificada por contenido. Ver [TESTING](TESTING.md) y [evidencias](evidence/phase-9/README.md).

Desarrollo 3001/5173 disponible y PostgreSQL `ready`, salud fase 9; QA 3101/4173 cerrado. Datos ficticios, sin publicar/desplegar/push ni correo externo. Sin prueba de carga, lector de pantalla, otros motores o auditoría de seguridad integral. Reglas comerciales excluidas y límites técnicos permanecen explícitos arriba; no se consideran módulos implementados de fase 10.
