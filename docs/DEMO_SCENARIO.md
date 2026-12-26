# Datos ficticios para presentación académica

Este guion prepara un conjunto reproducible para carga manual en una instalación local separada. No se precarga en desarrollo ni se publica como información institucional. Los importes son ejemplos, no tarifas aprobadas. No se incluyen contraseñas; cada operador elige las suyas y verifica las cuentas mediante correo capturado. [Preparación de cuentas](OPERATIONS.md).

| Dato | Valor de ejemplo y uso |
|---|---|
| Administrador | Cuenta elegida `administracion@example.test`, registrada/verificada y sin mascotas/atenciones; habilitación explícita con bootstrap local |
| Propietario | `propietario@example.test`, nombre «Ana Demostración» |
| Veterinario | Invitación `veterinario@example.test`, nombre «Médico de prueba»; habilitar agenda y servicio expresamente |
| Cajero | Invitación `caja@example.test`, nombre «Caja de prueba» |
| Mascota | «Luna de prueba», especie canina; nacimiento/sexo/peso ficticios introducidos por el operador |
| Servicio | «Consulta de demostración», precio opcional de ejemplo C$ 100.00; asignar al veterinario |
| Categoría/producto | «Material de demostración» / «Insumo ficticio», unidad base `unidad`, precio de ejemplo C$ 10.00 |
| Proveedor/lote | «Proveedor ficticio» / `DEMO-001`, recepción 3.000 unidades; si es perecedero seleccionar vencimiento futuro y marcarlo expresamente |
| Consulta | Motivo «Presentación académica con datos ficticios»; categoría demostrativa elegida por el médico, sin diagnósticos automáticos ni datos de una mascota real |
| Consumo | 0.250 unidades de insumo para demostrar precisión; ejemplo técnico, sin equivalencia de dosis ni conversión clínica |
| Venta | 1.000 unidad de insumo; precio C$ 10.00, efectivo recibido C$ 20.00, cambio C$ 10.00; caja inicial C$ 20.00, esperado C$ 30.00 |

1. Instalar localmente, registrar/verificar administrador elegido y ejecutar bootstrap antes de crear sus mascotas/atenciones. Invitar personal; registrar propietario y mascota. No reutilizar cuentas institucionales.
2. Crear servicio/producto/proveedor ficticios, asignar servicio y habilitar agenda del médico; recibir lote. Comprobar existencia 3.000 antes de consumir/vender.
3. Propietario solicita un bloque disponible en la agenda de prueba; veterinario confirma. Respetar las condiciones temporales de la aplicación: no cambiar reloj ni editar SQL para una presentación manual. Si la cita aún no puede iniciarse, presentar los estados y usar la evidencia aislada de fase 11 para el recorrido completo.
4. En una cita habilitada, iniciar/finalizar consulta, registrar texto ficticio, publicar expresamente una sección y solicitar/confirmar consumo 0.250. Comprobar stock 2.750. Mantener notas internas privadas; receta no descuenta inventario.
5. Cajero abre caja con C$ 20.00. Para demostrar una venta independiente de producto, cobra 1.000 unidad por C$ 10.00; stock final 1.750 y efectivo esperado C$ 30.00. El servicio de C$ 100.00 no está incluido en estos totales: si se cobra también, revisar la cotización y sumar ese ingreso efectivo a la conciliación. No confundir venta independiente con comprobante de una consulta del propietario.
6. Para demostrar comprobante propio, cobrar la atención por su código y abrir el historial del propietario; probar otra cuenta sin acceso. Al completar consulta, enviar valoración, mostrar pendiente y aprobar desde administración. Enviar una queja ficticia, responder y resolver conservando historial. Los reportes muestran agregados conforme a los filtros.
7. Cerrar caja con el efectivo realmente esperado. Si se demuestra anulación, hacerlo antes de cerrar, con administrador/motivo y sin retorno automático del stock. No borrar movimientos ni historia para «reiniciar» el guion.

Para repetir desde cero utilizar otra instalación/base local de demostración o recuperar un respaldo conocido en una base nueva según OPERATIONS.md. No limpiar tablas de una base compartida. Los casos automatizados `tests/e2e/integration.spec.ts` ya preparan un flujo ficticio completo aislado; incluyen simulación temporal de una cita, explícita y exclusiva de QA. Evidencia en [fase 11](evidence/phase-11/README.md). No dejan usuarios demo de acceso garantizado después de limpiar sus fixtures.
