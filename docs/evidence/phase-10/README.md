# Evidencias de fase 10 — 14/12/2026

Fase completada. Datos ficticios de `_test`, sin publicación externa, mensajes externos ni administrador institucional precargado. La publicación del recorrido afecta exclusivamente al portal de QA y se retira/restaura al terminar. El clúster conservaba fixtures de pruebas anteriores interrumpidas; no se borraron IDs ajenos.

Entorno: Chrome local mediante Playwright existente, web `http://127.0.0.1:4173`, API 3101. **Browser plugin not available**, por eso se usa el flujo Playwright del repositorio. La app de desarrollo se mantiene separada en 5173/3001.

Flujos: propietario → valorar consulta completada → aprobación/ocultación administrativa → publicación/retiro público; queja propia → respuesta/resolución/reapertura → historial propio; dashboard → reportes clínicos/personal/medicamentos vendidos; borrador institucional privado → confirmación/publicación explícita → retiro. Reportes base: resumen/agenda/inventario/ventas → filtros → Excel XML/PDF → error de intervalo. Siete anchuras: 1920, 1440, 1280, 1024, 768, 390 y 360.

| Comprobación | Resultado observado |
|---|---|
| Identidad / contenido | URL, título, encabezado y datos conectados de administración/propietario/público |
| Overlay / consola | Sin overlay Vite, errores de página ni warnings/errores de consola durante el recorrido |
| Responsive | 98 combinaciones: cuatro reportes base y diez vistas avanzadas × siete anchuras. Sin overflow horizontal global; tablas amplias con scroll local deliberado |
| Accesibilidad automatizada | Axe en 31 superficies: 28 vistas a 1440/390 y tres diálogos móviles; sin violaciones detectadas |
| Teclado | Foco veterinario → Tab a especie, envío de filtros; Enter/Escape y retorno de foco en valoración. Sin afirmar recorrido manual de cada control |
| Permisos / privacidad | Propietario consulta su historial; queja privada; valoración inicialmente privada y publicación moderada. Comentario con etiqueta script se representa como texto, sin ejecutarse |
| Reportes conectados | Enfermedad/vacuna registradas, categoría de medicamentos y venta de C$ 15.50; sin notas privadas. Filtros visibles coinciden con médico/categoría de URL después de cargar opciones |
| Publicación | Borrador no visible; publicación exige confirmación y motivo; retiro/restauración del contenido ficticio al terminar |
| Excel | Descarga real `.xml`, nombre esperado, filtros presentes y XML bien formado en DOMParser; fórmula inhabilitada por celdas String comprobada en unitarias |
| PDF | CSS print y archivo generado; cabecera PDF y una página por estructura. Sin revisión raster del PDF ni diálogo nativo |
| Texto / movimiento | 360 px con tamaño raíz 200% sin overflow global; preferencia de movimiento reducido emulada, sin afirmar zoom nativo ni auditoría integral de animaciones |

El avance inicial pasó 1/1 y se repitió después de corregir columnas y un gráfico que comparaba cantidades con dinero. Los gráficos finales comparan frecuencias, con cero de ancho cero. La primera ampliación pasó reportes base y falló un selector QA de «Pendiente» ambiguo; el segundo caso dependía del primero. Corregido el selector y declarada ejecución serial, repetición avanzada 2/2 aprobada. La inspección detectó un defecto real: los filtros asíncronos mostraban «Todos» aunque la URL filtraba médico/categoría. Corregida la selección al cargar opciones y añadidas aserciones; pasada seleccionada **3/3 en 2.8 min** (`phase10-final-browser.log`). Después se añadió el banner compartido al detalle del propietario y se repitieron los dos casos avanzados: **2/2 en 1.6 min**, con capturas avanzadas regeneradas y detalle propio reinspeccionado en escritorio/móvil. Un intento previo no inició pruebas por un nombre de proyecto inexistente, corregido usando la configuración Chrome del repositorio. No se suman repeticiones ni se presenta esto como regresión Chrome completa de fases anteriores.

| Vista | Escritorio | Móvil |
|---|---|---|
| Resumen | [1440](reportes-overview-1440.png) | [390](reportes-overview-390.png) |
| Agenda | [1440](reportes-agenda-1440.png) | [390](reportes-agenda-390.png) |
| Inventario | [1440](reportes-inventory-1440.png) | [390](reportes-inventory-390.png) |
| Ventas/caja | [1440](reportes-commerce-1440.png) | [390](reportes-commerce-390.png) |
| Dashboard | [1440](dashboard-1440.png) | [390](dashboard-390.png) |
| Moderación | [1440](moderacion-1440.png) | [390](moderacion-390.png) |
| Queja administrativa | [1440](queja-admin-1440.png) | [390](queja-admin-390.png) |
| Contenido | [1440](contenido-1440.png) | [390](contenido-390.png) |
| Clínica | [1440](reporte-clinico-1440.png) | [390](reporte-clinico-390.png) |
| Personal | [1440](reporte-personal-1440.png) | [390](reporte-personal-390.png) |
| Medicamentos vendidos | [1440](medicamentos-vendidos-1440.png) | [390](medicamentos-vendidos-390.png) |
| Solicitudes propias | [1440](opiniones-propietario-1440.png) | [390](opiniones-propietario-390.png) |
| Detalle propio | [1440](queja-propietario-1440.png) | [390](queja-propietario-390.png) |
| Opiniones públicas | [1440](opiniones-publicas-1440.png) | [390](opiniones-publicas-390.png) |

[Excel XML de prueba](reporte-agenda.xml) · [PDF de prueba](reporte-agenda.pdf).

Diálogos: [valoración](valoracion-formulario-390.png), [moderación](moderacion-formulario-390.png), [publicación](publicacion-formulario-390.png). Total: 31 PNG. Inspección manual de la galería y correcciones registradas en TESTING.md; las capturas de página completa largas se presentan reducidas en el visor, sin afirmar revisión de cada píxel.

La captura comercial base representa estado vacío; el reporte avanzado de medicamentos contiene una venta real ficticia. Conciliación pagada/anulada y cantidades fraccionarias cubierta por API, sin afirmar revisión visual de todas las variantes. Sin prueba en Microsoft Excel de escritorio, otros navegadores, lector de pantalla, carga, seguridad integral ni certificación WCAG. PDF comprobado por estructura/CSS, sin revisión raster ni diálogo nativo.
