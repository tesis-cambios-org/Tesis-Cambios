# Evidencia de fase 8

Chrome/Playwright, datos ficticios en PostgreSQL `_test`. Las capturas no representan existencias, personal, recetas o precios institucionales. Resultado y límites en [TESTING](../../TESTING.md) y [PHASE_8](../../PHASE_8.md). Dieciséis capturas finales inspeccionadas; cierre documental del 14/12/2026. Capturas generadas el 13/12/2026, conservando su fecha y datos de prueba.

| Superficie | Escritorio | Móvil |
|---|---|---|
| Inicio administrativo | [1440 px](admin-inicio-1440.png) | [390 px](admin-inicio-390.png) |
| Existencias y alertas | [1440 px](admin-existencias-1440.png) | [390 px](admin-existencias-390.png) |
| Lotes | [1440 px](admin-lotes-1440.png) | [390 px](admin-lotes-390.png) |
| Movimientos | [1440 px](admin-movimientos-1440.png) | [390 px](admin-movimientos-390.png) |
| Consumo propio del veterinario | [1440 px](vet-consumos-1440.png) | [390 px](vet-consumos-390.png) |
| Solicitudes para caja, estado vacío | [1440 px](caja-solicitudes-1440.png) | [390 px](caja-solicitudes-390.png) |
| Reposición | — | [Diálogo a 390 px](reposicion-390.png) |
| Ajuste de lote | — | [Diálogo a 390 px](ajuste-390.png) |
| Preparar consumo | — | [Diálogo a 390 px](consumo-390.png) |
| Texto al 200 % y movimiento reducido | — | [360 px](existencias-texto-200-360.png) |

El barrido automatizado recorre once vistas de administración, veterinario y caja en 1920, 1440, 1280, 1024, 768, 390 y 360 px, a 960 px de alto. Tablas con desplazamiento horizontal local; formularios largos con desplazamiento dentro del diálogo. La captura de texto ampliado espera el título y los datos cargados antes de medir. No hay comparación de cada píxel en las 77 combinaciones ni certificación WCAG por axe; no se probó lector de pantalla, Firefox o Safari.

Los tres diálogos se capturan en el área visible de 390×844, evitando artefactos de captura de página completa con modales nativos. La repetición del barrido usa un fixture sin receta solicitada; por eso las capturas finales de caja muestran el estado vacío. El recorrido funcional separado comprueba la lectura de una solicitud emitida y la ausencia de notas internas.
