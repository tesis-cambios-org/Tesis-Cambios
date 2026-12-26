# Evidencia de fase 7

Chrome/Playwright, datos ficticios en PostgreSQL `_test`; sin cuentas institucionales ni correo externo. Las capturas muestran registros de QA, no personal o tarifas confirmados. Resultado consolidado y límites en [TESTING](../../TESTING.md) y [PHASE_7](../../PHASE_7.md).

Trece capturas finales inspeccionadas después de la pasada específica 8/8. La captura al 200 % espera el contenido real; reemplaza una captura anterior que todavía mostraba carga. Sin superposiciones ni desbordamiento global observados en las superficies revisadas; las tablas mantienen desplazamiento local y los diálogos largos, desplazamiento interno.

| Superficie | Escritorio | Móvil |
|---|---|---|
| Administración | [1440 px](inicio-1440.png) | [390 px](inicio-390.png) |
| Personal | [1440 px](personal-1440.png) | [390 px](personal-390.png) |
| Categorías y nombre extenso | [1440 px](categories-1440.png) | [390 px](categories-390.png) |
| Horario profesional | [1440 px](horario-1440.png) | [390 px](horario-390.png) |
| Auditoría | [1440 px](auditoria-1440.png) | — |
| Mascotas | — | [390 px](mascotas-390.png) |
| Alta de producto | — | [Diálogo a 390 px](producto-formulario-390.png) |
| Edición de horario | — | [Diálogo a 390 px](horario-formulario-390.png) |
| Texto al 200 %, movimiento reducido | — | [360 px](inicio-texto-200-360.png) |

Barrido automatizado de 13 vistas en siete anchuras: 1920, 1440, 1280, 1024, 768, 390 y 360 px, a 960 px de alto. Dos formularios adicionales a 390×844 y texto ampliado a 360×900. Tablas con desplazamiento horizontal local; formularios largos con desplazamiento dentro del diálogo. La ausencia de desbordamiento global no significa que se haya comparado cada píxel en las 91 combinaciones. Axe y teclado complementan la inspección visual; no equivalen a certificación WCAG ni pruebas con lector de pantalla.
