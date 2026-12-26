# Fase 2 — Portal público

Continuación solicitada por el usuario después de la entrega de la base técnica. Alcance delimitado: portal público; autenticación, mascotas, agenda, clínica y operaciones comerciales conservan sus fases posteriores.

## Experiencia entregada

- Inicio con tres escenas fotográficas, mensajes, controles anterior/siguiente y pausa, servicios enlazados, equipo mediante desplazamiento, presentación institucional, opiniones de demostración y contacto.
- Catálogo de seis servicios con filtros por categoría, recuento, detalle individual, contenido orientativo, tarifa provisional y perfiles relacionados.
- Directorio de cuatro perfiles con filtros por área, retrato, enfoque de atención, servicios relacionados y credenciales pendientes de confirmar.
- Nosotros con presentación, misión y visión propuestas. Contacto con exclusivamente dirección, ubicación, teléfono y correo.
- Navegación pública y móvil, footer, estados de acceso/agenda no disponibles y página no encontrada para identificadores inválidos.
- Títulos y descripciones por ruta, Open Graph, recurso social local y `noindex`. Canonical/origen social absoluto se incorporan solo si se configura `VITE_PUBLIC_SITE_URL`.

Los botones de agenda muestran la selección de demostración en `/agendar?servicio=…&veterinario=…`. No consultan disponibilidad, reservan bloques, envían mensajes ni escriben datos. Las opiniones no proceden de consultas reales y no existe publicación/moderación de valoraciones en esta fase.

## Movimiento y lectura

El hero utiliza un intervalo de 7 segundos y una transición de opacidad de 600 ms. Mantiene geometría estable al cambiar el mensaje. La rotación se pausa temporalmente con hover o pestaña oculta, y de forma persistente al entrar el foco hasta una reanudación explícita. Movimiento reducido desactiva rotación y transición; los controles manuales permanecen disponibles.

El equipo usa un track cuyo alto se calcula desde el número de perfiles. A partir de 1024×600, su panel es sticky, con retrato y texto sincronizados, progreso continuo, controles numerados y transición de 450 ms. El progreso admite avanzar y retroceder, y el panel se libera al final sin capturar la rueda o bloquear el scroll. En móvil, ventanas de menos de 600 px de alto o movimiento reducido se muestran todos los perfiles en secuencia estática.

Los listeners y temporizadores se limpian al cambiar de ruta/modo. El progreso se calcula con requestAnimationFrame y listener pasivo; React actualiza el perfil solo cuando cambia el índice.

## Contenido y recursos

`apps/web/src/features/public/data/catalog.ts` contiene los fixtures únicos y `apps/web/src/services/public-catalog.ts` ofrece un adaptador de lectura a las pantallas. No se duplican precios o asignaciones por componente. Es un catálogo local de demostración, no una API ni un sustituto del CRUD de fase 7.

Los perfiles, tarifas, opiniones y textos institucionales se identifican como demostración/propuesta. La ubicación conocida es Chinandega, Nicaragua; dirección exacta, teléfono, correo, horarios y redes siguen pendientes. No se completaron con valores ficticios presentados como reales.

Los hotlinks fotográficos del ZIP no se pudieron recuperar. Se generaron nueve imágenes ilustrativas con la herramienta integrada image_gen, se inspeccionaron y se guardaron variantes WebP locales. [Prompts y reproducción](PUBLIC_IMAGE_PROMPTS.md), [dimensiones y hashes](PUBLIC_ASSETS.json). Los recursos finales están en `apps/web/public/assets/images/`; los PNG originales en `.asset-sources/`, fuera del bundle e ignorados por Git.

Se conserva DM Sans, Lucide y la paleta aprobada. `public.css` amplía la base con composiciones públicas y leyendas de demostración; no incluye frameworks, fuentes o iconos CDN. `PageBanner` continúa siendo la base de banners secundarios y del propietario; `HeroCarousel` comparte su familia visual.

| Referencia visual | Resultado / diferencia deliberada |
|---|---|
| P01: hero, servicios editoriales, equipo, nosotros, opiniones y contacto | Se conserva la secuencia y la identidad; fotos remotas sustituidas por ilustrativas locales, sin copiar páginas completas |
| Equipo de plantilla con cálculo de índice pero sin pinning efectivo | Track y sticky reales, progreso reversible y liberación comprobada; móvil y movimiento reducido muestran la secuencia completa |
| Datos de plantilla que parecen institucionales | Tarifas, perfiles, opiniones y misión/visión marcados; contactos y credenciales desconocidos permanecen pendientes |

## Verificación y límites

Resultados ejecutados, capturas y fallos intermedios: [TESTING](TESTING.md). Estado general y siguiente fase: [PROGRESS](PROGRESS.md). Riesgos pendientes: [KNOWN_ISSUES](KNOWN_ISSUES.md).

Se mantiene el prototipo sin indexación ni publicación. Los metadatos se actualizan en cliente: no se han verificado crawlers sociales ni prerender/SSR de producción, y el fallback SPA no representa un HTTP 404 específico por ruta. La validación de contenido institucional sigue siendo necesaria antes de cualquier publicación.

No se conectaron PostgreSQL, correo, sesiones, datos clínicos ni archivos privados. No se implementaron módulos de negocio de fases posteriores. El servidor de desarrollo encontrado en 3001/5173 se conservó; las pruebas usan API 3101 y preview 4173 y detienen esos servidores al finalizar.
