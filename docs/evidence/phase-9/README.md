# Evidencia de fase 9

Chrome/Playwright con datos ficticios y PostgreSQL `_test`. Nombres, recetas, importes y existencias no son información institucional. Veintiséis capturas finales inspeccionadas el 14/12/2026, tras ajustar separación de bloques/importes y el contenedor público del propietario. Resultado y límites en [TESTING](../../TESTING.md) y [PHASE_9](../../PHASE_9.md).

| Superficie | Escritorio | Móvil |
|---|---|---|
| Caja propia | [1440 px](caja-apertura-1440.png) | [390 px](caja-apertura-390.png) |
| Punto de venta | [1440 px](caja-pos-1440.png) | [390 px](caja-pos-390.png) |
| Atenciones sin cobrar | [1440 px](caja-pendientes-1440.png) | [390 px](caja-pendientes-390.png) |
| Historial del cajero | [1440 px](caja-historial-1440.png) | [390 px](caja-historial-390.png) |
| Comprobante del cajero | [1440 px](caja-comprobante-1440.png) | [390 px](caja-comprobante-390.png) |
| Cajas en administración | [1440 px](admin-cajas-1440.png) | [390 px](admin-cajas-390.png) |
| Ventas en administración | [1440 px](admin-ventas-1440.png) | [390 px](admin-ventas-390.png) |
| Comprobante en administración | [1440 px](admin-comprobante-1440.png) | [390 px](admin-comprobante-390.png) |
| Pagos propios del propietario | [1440 px](propietario-pagos-1440.png) | [390 px](propietario-pagos-390.png) |
| Comprobante propio del propietario | [1440 px](propietario-comprobante-1440.png) | [390 px](propietario-comprobante-390.png) |
| Comprobante con producto y despacho parcial | [1440 px](comprobante-productos-1440.png) | [390 px](comprobante-productos-390.png) |
| Cierre con esperado/contado | — | [Diálogo 390 px](cierre-390.png) |
| Confirmación de pago | — | [Diálogo 390 px](pago-390.png) |
| Anulación administrativa | — | [Diálogo 390 px](anulacion-390.png) |
| Texto al 200 % y movimiento reducido | — | [360 px](texto-200-360.png) |

[PDF de impresión generado por Chrome](comprobante-impresion.pdf), con datos ficticios y sin validez fiscal. La descarga de la aplicación es TXT UTF-8; imprimir permite usar el destino PDF del navegador. No hay conexión bancaria.

El barrido recorre diez vistas en 1920/1440/1280/1024/768/390/360 a 960 px de alto: 70 combinaciones. Axe analiza diez vistas a 1440/390 y tres diálogos móviles: 23 superficies. Los diálogos se capturan en el área visible de 390×844; tablas con desplazamiento horizontal local y formularios largos con desplazamiento interno. Se espera título, datos y render antes de medir; 200 % corresponde a fuente CSS, no zoom nativo. Sin comparación por píxel de todas las combinaciones, lector de pantalla, Firefox/Safari o certificación WCAG.
