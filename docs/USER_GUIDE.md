# Recorrido de demostración por rol

Usar exclusivamente datos ficticios y una instalación local. [Instalación y cuentas](OPERATIONS.md), [conjunto y guion de demostración](DEMO_SCENARIO.md). Sin cuentas/contraseñas predeterminadas. Los cuatro retratos públicos no son usuarios de acceso.

| Rol | Recorrido y comprobación |
|---|---|
| Propietario | Registrar/verificar correo, entrar en `/propietario`, completar perfil y mascota activa. Solicitar cita con servicio/médico disponible; consultar estados y responder propuestas. Leer solo secciones clínicas publicadas y comprobantes propios. Tras consulta completada, enviar una valoración única o queja privada. |
| Veterinario | Entrar en `/veterinario`; confirmar cita asignada, iniciar consulta, registrar diagnóstico/prevención/receta/exámenes y finalizar. Publicar explícitamente cada sección para el propietario; notas internas siguen privadas. Solicitar/confirmar consumo propio cuando corresponda: una receta no descuenta stock. |
| Cajero | Entrar en `/caja`, abrir su propia caja, consultar atención por código, revisar precios/lotes y confirmar pago completo por un medio. En efectivo revisar recibido/cambio. Emitir comprobante y cerrar con efectivo contado; diferencia exige motivo. Recibo no fiscal. |
| Administrador | Entrar en `/administracion`; invitar personal, habilitar agenda/servicios, gestionar catálogos/precios opcionales, proveedores y lotes. Revisar ajustes auditados, moderar valoraciones, gestionar quejas y consultar reportes agregados. Publicar textos solo tras revisión expresa. |

Agenda de demostración: lunes a viernes 08–17, descanso 12–13; fines de semana cerrados. Pendientes/propuestas expiran a 24 horas configurables o al inicio. Se conserva la cita original mientras se responde a una alternativa; desactivar mascota no cancela citas. Cambios de personal que afectan atenciones vigentes se bloquean.

Inventario: seleccionar unidad base, hasta tres decimales y sin conversiones; productos perecederos requieren lote/vencimiento. FEFO excluye lotes desde el día siguiente a su vencimiento en Managua. Una anulación de venta exige administrador y caja original abierta; revierte pago, sin retorno automático de stock. Las correcciones conservan historial y requieren motivo.

Reportes distinguen prescrito, consumido, vendido y aplicado. Medicamentos más vendidos dependen de la clasificación del catálogo; enfermedades por diagnóstico registrado y vacunas por aplicación. No hay diagnósticos automáticos ni evaluación automática de calidad. Atenciones sin cobro muestran conteos, sin deudas estimadas. Excel se exporta como SpreadsheetML `.xml`; PDF usa impresión del navegador.

Ante error de red usar la acción de recarga/reintento. Si la sesión expiró, volver a iniciar sesión; no compartir cuentas ni URLs de verificación. Ante conflicto de reserva/stock/cobro, actualizar y revisar el estado antes de volver a confirmar. Los flujos de escritura usan controles del servidor y claves idempotentes, pero no sustituyen la revisión del comprobante y estado vigente.

Las rutas `/base/*` son referencias visuales sin autorización de roles. La ausencia de personal, citas, precios o existencias produce estados vacíos reales; no se debe resolver con datos institucionales inventados. Límites detallados en [KNOWN_ISSUES](KNOWN_ISSUES.md).
