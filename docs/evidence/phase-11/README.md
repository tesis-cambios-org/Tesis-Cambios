# Evidencias de integración — fase 11, 15/12/2026

Chrome instalado 158.0.8127.109 mediante Playwright existente; Node v24.21.0. Browser plugin not available. QA: preview 4173/API 3101 y PostgreSQL `_test`, separados del desarrollo 5173/3001. Datos ficticios; ninguna publicación externa, envío de correo, promoción de cuenta institucional ni despliegue.

## Recorrido conectado

Una misma mascota/reserva creada por API real → confirmación veterinaria por interfaz → consulta/borrador por interfaz → consumo preparado/confirmado por API → finalización/publicación por interfaz → cobro por API → ruta antigua redirigida y comprobante por interfaz → valoración/moderación por API → publicación y reporte agregado por interfaz. Se combinan navegador, API y comprobaciones SQL; no se presenta como un recorrido exclusivamente por clics.

La llegada del horario se simula modificando solo las fechas de la cita ficticia conocida en `_test`; no se cambia el reloj ni una cita de desarrollo. Cuentas/mascota y asignación del servicio son fixtures aislados, no instalación real de personal. Entrada 3.000; consumo 0.250 confirmado dos veces con la misma clave deja 2.750; venta de 1.000 deja 1.750. Servicio C$ 100 + producto C$ 10 = C$ 110, recibido C$ 120, cambio C$ 10; reintento conserva el mismo comprobante. Caja inicial C$ 20, cierre esperado/contado C$ 130 sin diferencia. Publicación explícita del resumen sin notas internas. Propietario ajeno recibe 404 y cajero no puede leer clínica/reportes administrativos (403).

Error de red inducido → mensaje visible → «Volver a cargar» activado con Enter → lista vacía recuperada. Sesión eliminada en DB como fixture de revocación: siguiente lectura 401/no-store/nosniff y recarga redirige a acceso. No se espera ocho horas ni se afirma probar una caída real de infraestructura.

## Comprobaciones y alcance

Comprobación global final: **125/125 contratos/API**, lint/tipos/build aprobados. Primera regresión Chrome: 42 aprobados, dos fallos de QA (alias SQL inválido y selector de botón incorrecto), catorce sin resultado antes de la interrupción. Corregidos fixtures; integración/público/reportes **15/15 en 2.1 min** sobre la compilación final. Red/sesión aprobó de nuevo; propietario falló por PostgreSQL detenido y finalmente aprobó **2/2 en 4.2 min** después de recuperar el clúster y corregir su inicio Windows a consola oculta independiente. **58 casos únicos cubiertos en varias ejecuciones**, unión de títulos verificada. No se afirma una pasada 58/58 ni se suman repeticiones; detalles y comprobaciones del helper en TESTING.md.

Las suites ejercitan las siete anchuras 1920/1440/1280/1024/768/390/360, teclado/foco, textos extensos, errores/vacíos, movimiento reducido y axe. Los nuevos recorridos añaden cuatro combinaciones de comprobante/reporte a 1440/390 y dos estados de red a 390: **seis superficies axe sin incidencias**. No se suma esto a las superficies anteriores como si fueran todas únicas. Consola/página sin errores capturados en el recorrido conectado; el fallo de red es deliberado y no se presenta como consola limpia en ese caso.

Se inspeccionan las ocho capturas de esta galería. Dos son representantes copiados de la regresión clínica/caja de la madrugada; seis pertenecen a los nuevos casos finales. Tablas con desplazamiento horizontal local intencional. Capturas largas reducidas por el visor, sin revisión de cada píxel. El estado recuperado se captura desde arriba y antes de axe para evitar el artefacto de cabecera fija desplazada tras foco/scroll; sin ocultar el foco ni modificar el producto.

| Estado | Escritorio | Móvil |
|---|---|---|
| Comprobante propio integrado | [1440](comprobante-propio-1440.png) | [390](comprobante-propio-390.png) |
| Reporte clínico agregado | [1440](reporte-clinico-1440.png) | [390](reporte-clinico-390.png) |
| Error de red inducido | — | [390](error-red-390.png) |
| Reintento recuperado | — | [390](reintento-recuperado-390.png) |
| Consulta veterinaria, regresión | — | [390](consulta-veterinaria-390.png) |
| Comprobante de caja, regresión | — | [390](comprobante-caja-390.png) |

Algunas suites anteriores guardan en Temp y otras regeneran su carpeta de fase; esta ejecución no implica reinspección manual de todas las galerías históricas. Originales de docs/sources conservados. Limpieza limitada a IDs propios; pueden quedar fixtures de ejecuciones interrumpidas y no se borran datos ajenos.

## Mediciones locales

[Datos completos](performance-local.json) y [comparación de entrada JS](bundle-comparison.json). Doce navegaciones (tres por ruta), ventana 1280×720, mismo contexto con caché sucesiva, sin throttling ni carga concurrente. Tiempo observado hasta H1/diseño estable, no hasta completar toda lectura asíncrona. LCP mediante PerformanceObserver al terminar cada muestra; no medición de campo ni certificación Core Web Vitals.

| Ruta | Mediana navegación, ms | Mediana DOMContentLoaded, ms | Mediana LCP observado, ms |
|---|---:|---:|---:|
| Inicio | 611 | 69.7 | 148 |
| Servicios | 179 | 54.1 | 136 |
| Nosotros | 259 | 58.3 | 184 |
| Opiniones | 256 | 53.5 | 192 |

Cinco lecturas por endpoint público: health mediana 8 ms/máximo 15; contenido 10/11; opiniones 9/12. Son HTTP/DB locales y conjunto pequeño de pruebas, no rendimiento de reportes privados, carga, red móvil o producción.

Entrada JavaScript de 480577 a 466164 bytes (**14413 menos, 3.0%**); gzip de 145910 a 142157 (**3753 menos, 2.6%**). Incluye retirar el preparador obsoleto y permitir que el empaquetador omita/difiera contratos no usados mediante sideEffects=false. No equivale a reducir en esa proporción todos los chunks, imágenes o tráfico; no se atribuyen diferencias de tiempos únicamente a este ajuste.

Sin Firefox/Safari, lector de pantalla, dispositivos físicos, Excel de escritorio, revisión rasterizada del PDF, pentest ni carga de producción. Backup/restauración, SMTP, retención y preparación de entrega corresponden al trabajo pendiente; no se inicia fase 12.
