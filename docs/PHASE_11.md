# Fase 11 — Integración y revisión general

Autorizada tras entregar fase 10 (D99). Completada/verificada el 15/12/2026 (D100–D101). Referencias: solicitud original §FASE 11, propuesta §requisitos no funcionales, REQUIREMENTS.md y políticas D58–D97. Detenerse antes de fase 12 hasta nueva continuación tras entregar; sin despliegue, push ni comunicación externa.

## Plan de comprobación

- Repetir comprobación global de contratos/API, tipos, lint y compilación; revisar concurrencia existente de agenda, administración, consumo y cobro.
- Regresión Chrome de todas las fases implementadas, en serie y con datos `_test`; no ejecutar pruebas API mutantes ni compilar mientras Chrome usa el bundle.
- Recorrido de una misma atención: reserva/confirmación, consulta, publicación, consumo separado, cobro/stock, comprobante, valoración moderada y reporte agregado. Simulación temporal explícita para evitar esperar al día de la cita; sin cambiar reloj del sistema ni datos de desarrollo.
- Revisar aislamiento por rol/registro, revocación de sesión, origen, datos privados y errores/reintentos. Revisión dirigida y pruebas, sin afirmar auditoría de seguridad integral.
- Medir tiempos locales reproducibles y tamaño del bundle; registrar entorno/datos y límites, sin presentar mediciones locales como capacidad de producción.
- Revisar siete anchuras, teclado/foco, estados de error/vacío, textos extensos, preferencia de movimiento reducido y axe. Evidencias y límites reales al cerrar.

Browser plugin not available: usar Playwright y Chrome instalados. Documentación/evidencias en repositorio autorizadas por la solicitud original §30. No editar ni publicar las fuentes de docs/sources. Conservar datos y fixtures ajenos; limpiar solo IDs propios.

## Ajustes implementados

Se corrigieron dos textos antiguos de pagos del propietario. La ruta heredada `/propietario/mascotas/:id/registros/payments` se conecta al historial real `/propietario/pagos` de la cuenta; no se presenta como filtro por mascota. Retirados el componente preparatorio OwnerRecordsPage, su adaptador sin consumidores y sus estilos exclusivos. Las lecturas clínicas continúan en los componentes publicados y los endpoints antiguos de compatibilidad conservan sus controles.

Salud/contratos actualizados a fase 11, sin nuevas tablas ni migraciones. Paquete de contratos marcado sin efectos laterales después de revisar que sus módulos solo declaran esquemas, tipos y funciones: permite al empaquetador omitir/diferir módulos no utilizados. Entrada JS de 480577 a 466164 bytes (14413 menos, 3.0%); gzip de 145910 a 142157 (3753 menos, 2.6%). También se retiró el preparador obsoleto. No es el total de todos los recursos ni se atribuyen diferencias de tiempos exclusivamente a ese ajuste. Sin nuevas dependencias ni cambios de lockfile.

Revisión dirigida: Argon2id y sesiones persistentes, cookies HttpOnly/SameSite y Secure en producción, verificación de correo, origen/cabecera en mutaciones, permisos por rol/registro, revocación DB y límites de intentos. Pruebas existentes cubren elevación de rol, sesión vencida/desactivación, recuperación, cookies de producción y spoofing de IP. API aplica no-store/nosniff y descargas clínicas CSP sandbox/attachment. No se encontraron usos de innerHTML/eval ni almacenamiento web de credenciales/datos clínicos en el código revisado. Esto no sustituye un pentest ni revisar infraestructura de producción.

Consulta `npm.cmd audit --omit=dev --json` inicial del 14/12/2026 y repetición final del 15/12/2026: cero avisos de vulnerabilidades conocidas en dependencias instaladas de producción; reportes locales ignorados. Sin instalar/actualizar paquetes ni alterar el lockfile. Se mantienen pendientes infraestructura/retención/backup-restauración y las limitaciones ya documentadas.

## Resultados verificados

Durante la repetición del propietario, PostgreSQL dejó de responder: el registro confirmó terminación por interrupción de consola `0xC000013A`, con fallo posterior de lectura/limpieza. Se recuperó el mismo clúster y se corrigió el inicio Windows: PowerShell Start-Process con consola oculta independiente en lugar de depender solo de spawn detached de Node. Helper sin inicialización ni credenciales en argumentos; sintaxis PowerShell/Node y arranque real revisados. Las comprobaciones del propietario rechazan alertas de carga y esperan el formulario antes de revisar foco; resultado de repetición en TESTING.md. Sin recrear bases, migraciones o entornos.

Comprobación global inicial y final: **125/125 contratos/API**, lint, tipos y compilación aprobados. Nuevo recorrido conectado prueba una reserva real, confirmación/consulta/publicación por interfaz, consumo 0.250 de entrada 3.000, cobro de servicio/producto C$ 110, reintentos sin duplicar, saldo 1.750, comprobante propio, moderación pública y reporte agregado sin notas/identidades. La cita ficticia se adelanta en DB para simular llegada del horario, sin cambiar el reloj ni la base de desarrollo.

Primera regresión Chrome quedó interrumpida con 42 aprobados, dos fallos de QA y catorce sin resultado. Corregidos alias SQL inválido y selector de botón; repetición de integración/público/reportes **15/15 en 2.1 min** sobre la compilación final. Red/sesión aprobó otra vez; propietario falló por PostgreSQL detenido y finalmente aprobó **2/2 en 4.2 min** tras corregir el inicio Windows. **58 casos únicos cubiertos en varias ejecuciones**, con unión de títulos verificada. No se afirma una sola pasada 58/58 ni se suman repeticiones. Lint/formato/tipos de QA y sintaxis/arranque del lanzador final aprobados, sin repetir global 125 después del helper. Ocho capturas específicas inspeccionadas; detalle en TESTING.md.

Doce navegaciones públicas locales: medianas de 179–611 ms hasta H1/diseño estable; LCP observado 136–192 ms. Quince lecturas HTTP públicas: medianas 8–10 ms. Chrome 158/Node 24.21, 1280×720, caché sucesiva, sin throttling/carga. Son mediciones de este equipo y conjunto pequeño, no todas las lecturas asíncronas, reportes privados ni capacidad de producción. [Datos, galería y límites](evidence/phase-11/README.md).
