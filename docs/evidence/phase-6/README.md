# Evidencias de fase 6

Capturas finales de Chrome/Playwright del 13/12/2026, con datos ficticios de `_test`. Las trece imágenes fueron inspeccionadas visualmente. No contienen personal o atenciones institucionales confirmadas.

| Superficie | Escritorio | Móvil |
|---|---|---|
| Panel e indicadores propios | [1440 px](dashboard-1440.png) | [390 px](dashboard-390.png) |
| Calendario semanal | [1440 px](calendar-week-1440.png) | [390 px](calendar-week-390.png) |
| Calendario mensual | [1440 px](calendar-month-1440.png) | [390 px](calendar-month-390.png) |
| Expediente asignado | [1440 px](patient-1440.png) | [390 px](patient-390.png) |
| Borrador de consulta | [1440 px](draft-1440.png) | [390 px](draft-390.png) |
| Historia publicada del propietario | [1440 px](published-history-1440.png) | [390 px](published-history-390.png) |

[Vista de impresión](published-print-1440.png) y [PDF generado por Chrome](published-preview.pdf). El PDF es una prueba de la presentación de impresión, con identificación de mascota/cita/médico y marca académica; no una atención real, una factura ni generación PDF del servidor. No se probó una impresora física.

Las citas pasadas de clínica se preparan directamente en la base aislada para iniciar el escenario; esto no habilita reservas en fines de semana. Las reservas mediante API/UI y el horario elegido se comprueban en la regresión de citas. Nombres extensos y códigos QA largos sirven para verificar reflujo.

Se conservan DM Sans, paleta, sidebar operativa y banner/navegación superior del propietario definidos en DESIGN_SYSTEM. Las cifras proceden de registros propios: se sustituyen las cifras ilustrativas de referencia. La consulta se organiza en seis bloques editables y revisiones; no se copian páginas HTML ni se incorpora V05. Calendario en siete columnas en escritorio y lista diaria en pantallas menores.

Cobertura y resultados segmentados en [TESTING](../../TESTING.md).
