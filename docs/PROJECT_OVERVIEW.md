# Diagnóstico inicial — fase 0

Fecha: 11/12/2026, America/Managua. Método: revisión de fuentes y análisis estático; sin evaluación visual renderizada.

## Fuentes revisadas

1. Solicitud íntegra: `sources/user-request.txt`. Define método, restricciones, fases y punto de detención.
2. `Propuesta_Tesis_Veterinaria.docx`: anteproyecto y especificación funcional preliminar, diez secciones y RN-01–RN-13. Texto completo extraído en `sources/requirements-extracted.txt`.
3. ZIP `stitch_veterinaria_el_flaco_ui_ux.zip`: 40 `code.html` y `el_flaco_sistema_de_dise_o.md`, conservados bajo `sources/stitch_veterinaria_el_flaco_ui_ux/`. Sin imágenes, fuentes ni directorio `components/`.
4. Carpeta de trabajo inicialmente vacía; `git status` confirmó que no es repositorio. No había código o cambios previos que preservar.

La propuesta es funcionalmente prioritaria, pero se identifica a sí misma como preliminar. Sus afirmaciones sobre problemas del negocio son hipótesis para entrevistas, no hechos institucionales confirmados. Sus ejemplos de precios y los perfiles del HTML son demostrativos.

## Tecnología encontrada

HTML independiente, Tailwind mediante CDN, configuración inline repetida, DM Sans desde Google Fonts, Lucide desde `unpkg.com/lucide@latest` e imágenes de `lh3.googleusercontent.com`. JavaScript de manipulación DOM, sin framework, backend, migraciones, contratos API ni paquetes instalados. Node.js disponible: v24.21.0; Python no se pudo ejecutar y la extracción se realizó con .NET.

El inventario reproducible encontró DM Sans en 40/40 páginas y una sola configuración Tailwind distinta, repetida en todas. No detectó llamadas `fetch`/XHR/Axios ni persistencia en navegador. Esto no constituye una prueba de ausencia de cualquier mecanismo remoto posible; concuerda con la lectura de los scripts: las operaciones son demostraciones locales.

## Qué conservar

Identidad editorial cálida; tipografía única; colores y tamaños ya definidos; max-width de 1320 px; controles discretos; superficies neutrales; fotografía con `object-cover`; separación de portal y paneles; tarjeta de mascota como entidad; tablas operativas; filtros; formularios agrupados; testimonios marcados como demostración; contacto compacto sin mapa.

La principal y su variante móvil son casi idénticas (58 245 y 58 243 bytes). No son dos productos distintos: deben convertirse en una ruta responsive. La galería de estados P01 aporta referencias, no una página pública adicional.

## Hallazgos prioritarios y tratamiento

| Prioridad | Evidencia | Implicación y corrección planificada |
|---|---|---|
| Alta | V02 ofrece 20/30 min y horarios 10:30/15:30; D03 usa 15/20/30/90 min | Aplicar bloques de una hora de 08:00 a 17:00, último inicio 16:00, conforme al DOCX. No deducir reglas desde datos de plantilla. Validar servicios que requieran más de un bloque antes de implementarlos. |
| Alta | Consulta general C$350 en P02/C13; C$450 en D03/K02 | Un catálogo autorizado y precios históricos por línea; tarifas definitivas pendientes, no escoger una cifra como real. |
| Alta | C13 avanza a confirmación sin registrar; V04/K02/K01/D06 solo muestran alertas de éxito | Reconstruir casos de uso y estados; no reutilizar mensajes de éxito como operaciones reales. |
| Alta | K03 anuncia descuento al entregar; K02 muestra venta sin transacción | Definir un único movimiento de salida por entrega efectiva; venta, pago y salida relacionados y protegidos frente a reintentos. Nunca descontar dos veces. |
| Alta | P01 tiene listener scroll y paneles, pero `vet-scroll-track` solo es `relative`; no hay pinning/altura de recorrido | Reconstruir geometría sticky, progreso y liberación; cantidad dinámica de médicos. En móvil y movimiento reducido mostrar todos accesiblemente. |
| Media | P01 reduce transiciones CSS y pausa hero inicialmente, pero scroll no consulta movimiento reducido | Añadir alternativa estática completa, reacción a cambios de preferencia y limpieza de listeners/timers. |
| Media | 349 fragmentos sin destino, sumados por archivo con deduplicación interna | Definir rutas reales. El número incluye enlaces conceptuales entre pantallas; no son 349 funciones distintas. Ej.: #agendar-cita y #privacidad. |
| Media | Familias, colores y navegación duplicados en 40 documentos | Tokens, layouts y navegación únicos; evitar divergencias futuras. |
| Media | `min-h-[1024px]`, headers de altura fija, muchas columnas y tablas | Sustituir mínimo artificial por altura del viewport donde proceda; revisar reflow con contenido real. Son riesgos de código pendientes de prueba visual. |
| Media | C13 solo ofrece ordinaria/prioritaria | Usar baja, normal, alta y emergencia; urgencia percibida separada de prioridad clínica. |
| Media | C03 permite peso del propietario | Separar dato reportado de medición clínica registrada por médico; no sobrescribir peso clínico. |
| Media | V05 calcula dosis y publica constantes sin estar requerido | Fuera del alcance base; no implementar sin validación expresa. |
| Media | Formularios y tabs tienen semántica parcial, sin manejo global de foco/error | Definir labels, `aria-describedby`, resumen de errores, teclado de tabs y mensajes vivos. No certificar WCAG solo por `alt`. |
| Media | Recursos esenciales externos y Lucide `latest` | Descargar/licenciar/optimizar imágenes autorizadas, alojar fuentes y fijar dependencias al implementar. No se verificó disponibilidad/licencia de imágenes. |

## Pendientes de producto

El footer del DOCX requiere horarios y redes; las plantillas los omiten. Pueden estar en el footer, separados del apartado Contacto restringido por la solicitud; no inventar horarios de apertura al público ni enlaces sociales. El horario de reservas sí está especificado, sujeto a validación de descansos y días laborables.

Faltan vistas o estados especializados: pagos del propietario, edición/desactivación de mascota, expedientes clínicos completos, correcciones auditadas, adjuntos posteriores, reservas expiradas, rechazos con motivo, aceptación de reprogramación completa, proveedores, movimientos, reposición/lotes/ajustes, anulaciones, quejas administrativas, supervisión de citas/caja y exportaciones. Ver inventario y matriz de requisitos.

## Conclusión técnica

Las plantillas ofrecen una identidad consistente y composiciones aprovechables, pero no una aplicación funcional integrada. No procede migrar una arquitectura existente: hay que elegirla. La fase 1 queda pendiente de esa decisión fundamental según la primera instrucción del usuario.
