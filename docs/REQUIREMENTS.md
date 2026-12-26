# Requerimientos y trazabilidad

Entrega académica 0–12 completada el 15/12/2026 (D102–D104). Fase 12 incorpora documentación operativa, datos/cuentas ficticios sin precarga institucional, instalación limpia/build y recuperación lógica local verificadas; no añade requisitos de negocio ni cambia permisos. Detalles en PHASE_12.md/OPERATIONS.md. Producción y validaciones institucionales pendientes; las actualizaciones anteriores siguientes conservan contexto histórico.

Fase 11 completada/verificada (D99–D101): integración transversal de RF-04–25 y requisitos de permisos, consistencia, concurrencia, errores, responsive/accesibilidad y medición local. No agrega reglas clínicas/comerciales ni publica datos institucionales demostrativos. Ruta heredada de pagos conectada al historial real de la cuenta; preparador retirado. Global 125/125 y 58 casos Chrome cubiertos en varias ejecuciones, con límites en PHASE_11.md/TESTING.md. Entrega y respaldo/restauración resueltos posteriormente en fase 12, con límites productivos documentados.

Fase 10 completada/verificada (D93–D98): RF-23/24/25 incorporan dashboard y supervisión, valoración única moderada, quejas privadas con historial, reportes clínicos/personales/inventario/comerciales y exportación PDF/Excel XML. Incluye enfermedades más atendidas, vacunas más aplicadas y medicamentos más vendidos por categoría configurable. RF-01 integra opiniones aprobadas y textos institucionales/contacto publicados expresamente, sin publicar automáticamente catálogos ni convertir demostraciones en datos confirmados. Sin expediente clínico universal ni evaluación automática de calidad. Los pendientes son conteos sin deuda estimada no confirmada. Ver PHASE_10.md, TESTING.md y límites documentados. Las menciones posteriores de pendientes conservan el contexto de cada fase anterior.

Fuente principal: propuesta DOCX, secciones 1–10. Complementos: solicitud del usuario. Ningún requisito se considera implementado por existir una plantilla. Fases 1–2 aportan base y portal público demostrativo; fase 3 implementa RF-03 y autenticación, recuperación, sesiones y RBAC de RF-04. Fase 4 incorpora perfil editable y RF-05 (mascotas/fotografía/desactivación), con lecturas de RF-06/07 pendientes de productores clínicos. Fase 5 implementa RF-08–11 para citas y RF-12 para eventos de agenda/recordatorio: avisos internos y correo capturado localmente. Gestión del personal sigue en fase 7; prioridad clínica y panel veterinario completo quedan en fase 6. Ver PHASE_1.md–PHASE_5.md y TESTING.md para evidencia y límites.

Actualización fase 6: productores y lecturas publicadas de RF-06/07, prioridad profesional RF-11, panel/agenda por períodos de RF-13, consulta/correcciones RF-14, exámenes privados/publicación RF-15 y receta/solicitud de farmacia RF-16 implementados y verificados. Valoración promedio de RF-13 depende de fase 10 y se indica no disponible; consumo/entrega/stock de RF-16 quedan en fase 8. D13 resuelta en D69: asignación, sin delegación y publicación explícita. Catálogo diagnóstico local demostrativo; no equivalencia a clasificación oficial. Ver PHASE_6.md.

## Alcance y exclusiones

Actualización fase 8: RF-16 incorpora consumo clínico propio, pendiente sin reserva y confirmación única con salida FEFO; prescribir conserva stock. RF-17 incorpora lotes y existencias físicas/aptas, con tres decimales sin conversiones. RF-18 incorpora reposiciones, pérdidas/daños/vencimientos/ajustes, bloqueos, reversión auditada y alertas configurables. Venta y su movimiento asociado siguen en fase 9. RF-19 conserva la receta original y habilita lectura mínima de solicitudes para farmacia; entrega total/parcial/no realizada y despacho comercial siguen pendientes de fase 9. Consultar PHASE_8.md y D81–D86.

Una clínica y una sucursal. Cuatro roles; autenticación y notificaciones transversales. Se excluyen pagos en línea, facturación fiscal, contabilidad completa, hospitalización, múltiples sucursales, tienda virtual, teleconsulta y diagnóstico automático. Farmacia la despacha el cajero autorizado, sin rol adicional. Comprobantes internos sin validez fiscal.

## Matriz funcional

| ID | Requerimiento y fuente | Interfaz de referencia | Fase | Evidencia de aceptación futura |
|---|---|---|---|---|
| RF-01 | Portal: servicios, equipo/perfiles, misión/visión, opiniones moderadas y contacto (DOCX §2) | P01–P07 | 2 | Rutas navegables, contenido demo etiquetado, enlaces reales |
| RF-02 | Hero con pausa/manual; equipo sticky scroll-driven; banners compartidos (solicitud §14–15) | P01 y estados | 1–2 | Ida/vuelta, liberación natural, móvil y reducción de movimiento |
| RF-03 | Registro: nombres/apellidos, correo único, teléfono, nacimiento, contraseña y términos; verificar antes de acceder (DOCX §2) | A01–A04 | 3 | Cuenta no verificada denegada por API; verificación caduca y no reutilizable |
| RF-04 | Recuperación, sesión, perfil; personal creado y activado por administración (DOCX §2) | A05–A07, C29, D02 | 3/7 | Restablecer token válido; revocar sesión; propietario no puede asignarse rol |
| RF-05 | Múltiples mascotas, foto/especie/raza/sexo, nacimiento o edad aproximada, rasgos, alergias y esterilización; desactivar sin borrar (DOCX §3) | C01–C03 | 4 | CRUD autorizado por dueño; expediente conservado al desactivar |
| RF-06 | Expediente independiente: consultas, diagnósticos, tratamientos, recetas, exámenes, vacunas/desparasitación, peso y documentos autorizados (DOCX §3) | C05 parcial | 4/6 | Propietario solo lee publicados; médico registra mediciones |
| RF-07 | Vacunación: aplicación, siguiente dosis, profesional, lote y observaciones; recordatorios (DOCX §3/5) | C05 parcial | 4/6 | Trazabilidad lote/profesional y aviso conforme indicación |
| RF-08 | Solicitud con mascota/servicio/motivo/síntomas/urgencia/médico/fecha/bloque y código único (DOCX §4) | C13–C18 | 5 | Formulario validado y respuesta del servidor; identificador estable |
| RF-09 | Bloques de una hora, 08:00–17:00, último inicio 16:00; descansos/ausencias y pendientes reservan (DOCX §4) | C13/V02/D06 | 5/7 | Dos peticiones concurrentes no reservan médico ni mascota a la vez |
| RF-10 | Cambiar/cancelar hasta 24 h antes; nuevo horario necesita confirmación; médico puede rechazar/proponer con motivo (DOCX §4) | C19–C23/V02 | 5/6 | Casos a 24 h y justo antes/después, aceptación de propuesta e historial |
| RF-11 | Urgencia baja/normal/alta/emergencia; prioridad clínica validada por médico; contacto directo ante emergencia (DOCX §4) | C13 incompleta | 5 | No diagnostica ni promete atención inmediata; cuatro niveles |
| RF-12 | Correos y avisos internos de cambios y recordatorios (DOCX §4) | C28 | 3–6 | Evento confirmado genera aviso autorizado; reintento no duplica |
| RF-13 | Agenda día/semana/mes; citas, pendientes, consultas, mascotas únicas y promedio valoración (DOCX §5) | V01–V02 | 6 | Filtros y contadores derivados de registros, no cifras fijas |
| RF-14 | Consulta: síntomas, peso/temp., diagnóstico normalizado + texto, procedimientos de catálogo, tratamiento y seguimiento; correcciones históricas (DOCX §5) | V03–V04 | 6 | Finalización identifica fecha/médico; corrección preserva original |
| RF-15 | Exámenes y PDF/imágenes posteriores a consulta; publicación autorizada y notificación (DOCX §5) | C05/V04 parcial | 6 | Adjunto privado y resultado tardío sin reabrir indebidamente consulta |
| RF-16 | Receta con dosis/vía/frecuencia/duración/cantidad/indicaciones; solicitar despacho sin vender; consumo real único (DOCX §5) | V04/K03 | 6/8 | Prescribir no mueve stock; consumir dos veces mismo evento no descuenta doble |
| RF-17 | Productos, categorías, proveedores, unidad, compra/venta, mínimos y estado; lotes perecederos (DOCX §6) | D04 parcial | 7–8 | Producto con varios lotes y unidades consistentes |
| RF-18 | Entradas, venta, consumo, pérdida/daño/vencimiento/ajuste, motivo/fecha/responsable; alertas configurables (DOCX §6) | D04 parcial | 8–9 | Kardex conciliado, no negativos, FEFO apto y vencidos bloqueados |
| RF-19 | Despacho total/parcial/no realizado conservando receta (DOCX §6) | K03 | 8–9 | Comprar algunos o ninguno; cantidad entregada independiente de prescrita |
| RF-20 | Recuperar por código de cita sin expediente completo; servicios/procedimientos e históricos; venta con/sin cita/mixta (DOCX §7) | K02 | 9 | Buscar cita, venta independiente y nuevo precio no altera venta pasada |
| RF-21 | Efectivo/tarjeta/transferencia registrados sin banca; venta con código, cajero y comprobante interno imprimible/descargable (DOCX §7) | K02/K04 | 9 | Pago insuficiente bloqueado; recibo reproduce la operación persistida |
| RF-22 | Abrir con saldo, comparar esperado/contado separando medios; anulaciones autorizadas con motivo/reversión (DOCX §7) | K01/K04 | 9 | Caja cerrada no cobra; cierre conciliado y anulación conserva historia |
| RF-23 | Administrar personal, horarios, especialidades, catálogos, cuentas y supervisión; sin editar diagnóstico/receta (DOCX §8) | D01–D06 | 7/10 | Autorización por endpoint/registro y trazabilidad de cambios |
| RF-24 | Una valoración 1–5 por consulta completada; moderación pública; quejas pendiente/en revisión/resuelta con respuestas (DOCX §3/8) | C24–C25, D01 parcial | 4/10 | Doble valoración denegada; queja privada y publicación moderada |
| RF-25 | Reportes clínicos, agenda, personal, inventario, ventas/caja; fechas y filtros; PDF/Excel (DOCX §8) | D05 parcial | 10 | Cuadran con transacciones; separar recetados/vendidos y cobrado/pendiente |

## Roles y permisos

Actualización fase 9 (completada/verificada, D92): RF-19 incorpora resultado total/parcial/no realizado y producto/cantidad efectivamente entregados, conservando receta original y sin conversiones. RF-20 incorpora consultas finalizadas por código, servicios/procedimientos y precios históricos, ventas independientes y mixtas. RF-21 incorpora pago completo por un medio, efectivo/cambio, tarjeta/transferencia sin banca y comprobante interno imprimible/descargable propio. RF-22 incorpora apertura/cierre por cajero, conciliación y diferencia justificada; anulación total administrativa con caja original abierta y reversión del pago sin retorno automático de stock. RF-18 incorpora salida por venta FEFO atómica con pago, separada de consumo clínico. Políticas D88–D90; caja cerrada/devolución parcial fuera del alcance aprobado. Consultar PHASE_9.md y TESTING.md para el estado realmente comprobado.

Actualización fase 7 (implementada/verificada): RF-04 incorpora altas de personal mediante invitaciones administrativas, correo verificado y aceptación; bootstrap local de primer administrador sin contraseña predeterminada. RF-09 incorpora edición de horarios/ausencias/servicios que rechaza afectar atenciones vigentes. RF-17 tiene catálogos de categorías/productos/proveedores, unidad base y precios opcionales; stock/lotes/alertas ejecutables pendientes de fase 8. RF-23 incorpora directorios de personal/propietarios/mascotas, altas de mascotas, roles, especialidades y catálogos auditados; supervisión y reportes avanzados de fase 10 pendientes. Sin lectura clínica universal ni edición de diagnósticos/recetas por administración. Consultar PHASE_7.md, TESTING.md y D74–D80.

| Recurso / acción | Propietario | Veterinario | Cajero | Administrador |
|---|---|---|---|---|
| Perfil/cuenta | Propio | Propio | Propio | Gestiona cuentas/personal |
| Mascotas identificativas | Propias | Consulta pacientes autorizados | Datos mínimos para cobro | Gestiona registro |
| Citas | Propias, límite de 24 h | Agenda asignada, aceptación/rechazo/propuesta | Datos necesarios para cobrar | Supervisión |
| Expediente/diagnóstico | Lectura publicada de propias | Registra/corrige con auditoría, autorizado por paciente | Sin expediente completo | Acceso mínimo autorizado; sin alterar clínica |
| Recetas/exámenes/vacunas | Lee publicados de propias | Emite/registra/autoriza publicación | Solo información necesaria de despacho | Sin alterar recetas/diagnósticos |
| Disponibilidad de productos | Según necesidad del portal, sin tienda | Consulta/prescribe | Consulta/entrega/cobra | Catálogo/precios/lotes/ajustes |
| Venta/comprobante | Lee propios | Datos clínicos necesarios, sin cobro | Registra en su caja abierta | Supervisa/anula con motivo |
| Opiniones/quejas | Emite propias | Indicadores personales autorizados | Sin administración | Modera/responde/supervisa |
| Reportes | Sin acceso global | Estadísticas personales | Historial/cierre autorizado | Reportes por autorización |

No se concede acceso universal al administrador. La política concreta de asignación clínica debe cerrarse antes de fase 6. Todos los permisos se aplican en servidor, servicios y consultas; ocultar botones es solo presentación.

## RN-01–RN-13: invariantes y prueba prevista

| Regla DOCX | Control de servidor/base de datos previsto | Prueba esencial |
|---|---|---|
| RN-01 | Sesión verificada y autorización por rol/registro | Acceso directo sin verificar y acceso a mascota ajena denegados |
| RN-02 | FK y desactivación lógica; sin borrado de historia | Desactivar conserva consultas y vacunas |
| RN-03 | Exclusión transaccional médico/mascota; reloj servidor y límite 24 h | Dos reservas simultáneas y casos frontera |
| RN-04 | Propuesta + aceptación explícita + bitácora | Proponer no equivale a confirmar |
| RN-05 | Autor veterinario, acceso por paciente, revisión auditada | Cajero/admin no alteran clínica; revisión conserva original |
| RN-06 | Receta vinculada mascota/consulta y separada de venta | Emitir receta no crea pago ni salida |
| RN-07 | Validar lote/stock, bloqueo y evento de movimiento único | Vencido, sobreventa y reintento bloqueados |
| RN-08 | Códigos únicos y unicidad de cobro por prestación realizada | Dos cobros concurrentes no duplican servicio |
| RN-09 | Estados clínico/pago separados y reversión trazable | Consulta completada pendiente de pago válida |
| RN-10 | Líneas vendidas opcionalmente relacionadas con receta | Compra parcial/cero y venta sin cita |
| RN-11 | Precio autorizado congelado por línea; caja abierta y cajero | Cambio de tarifa no altera histórico; caja cerrada rechaza |
| RN-12 | Transacción, claves idempotentes y restricción de eventos | Fallo intermedio revierte; reintento devuelve resultado único |
| RN-13 | Unicidad consulta/valoración, consulta completada, moderación | Duplicado y publicación no moderada denegados |

## No funcionales

Seguridad de sesiones/contraseñas, aislamiento por registro, archivos privados, auditoría, backups y recuperación comprobable; validación central, integridad transaccional, código modular y documentación. Medir tiempos con volumen definido, paginar listas y optimizar imágenes/consultas. No inventar SLA ni tiempos garantizados aún.

Referencia WCAG 2.2 AA de la solicitud: teclado, foco visible, labels, errores asociados, contraste, áreas táctiles, semántica y reducción de movimiento. Todas las rutas a 1920/1440/1280/1024/768/390/360 px; tablas pueden desplazar dentro de su área, no todo el documento.

## Configuración pendiente de validar

Servicios/tarifas y datos institucionales reales; campos definitivos; días/descansos/ausencias; plazo de reserva pendiente; política de ocupación al proponer reprogramación; anulaciones y devoluciones físicas; alerta de vencimiento; retención/backup y formato académico. No bloquear fase 1 por datos comerciales sustituibles, pero no implementar reglas irreversibles sin cerrar su decisión.
