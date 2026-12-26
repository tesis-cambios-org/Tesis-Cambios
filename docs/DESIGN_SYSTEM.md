# Sistema de diseño identificado

Estado al 12/12/2026: base implementada y verificada en fase 1. Tokens en `apps/web/src/styles/tokens.css`, estilos compartidos en `global.css`, componentes en `components/` y layouts en `layouts/`. Fuente: pantalla principal y `sources/stitch_veterinaria_el_flaco_ui_ux/el_flaco_sistema_de_dise_o.md`. No se impone una estética nueva.

## Identidad y tipografía

DM Sans en 40/40 plantillas. El enlace solicita pesos 400–800, normal/cursiva y eje óptico 9–40. Lucide para iconos lineales. Hospedar fuentes y recursos autorizados localmente al implementar; conservar licencias. No confundir aliases `display`, `title`, `body` con familias diferentes: todos son DM Sans.

| Uso | Escritorio | Móvil | Peso / interlineado |
|---|---|---|---|
| Hero | 60 px | 32 px | 700 / 66 y 38 px |
| Título página | 44 px | 30 px | 700 / 50 y 36 px |
| Título sección | 36 px | 26 px | 700 / 42 y 32 px |
| Subtítulo | 22 px | Ajustar por contexto | 600 / 30 px |
| Encabezado de contenido | 18 px | 18 px | 600 / 26 px |
| Cuerpo amplio / normal | 16 / 15 px | 16 / 15 px | 400 / 26 y 24 px |
| Navegación / botón | 14 px | 14 px | 500 / 600; línea 20 px |
| Caption / micro | 13 / 12 px | Reservar para apoyo | 400 / 500; línea 18 / 16 px |

Usar tamaños fluidos entre extremos cuando convenga; no ampliar todos los títulos operativos al tamaño del hero. Espaciado negativo de títulos según fuente: −1.2 px hero, −0.8 px página, −0.6 px sección; comprobar legibilidad al renderizar.

## Colores

| Token propuesto | Valor | Función |
|---|---|---|
| brand-orange | #E86F25 | Identidad, indicadores, detalles |
| brand-orange-soft | #F49B59 | Acento secundario |
| primary / on-primary | #C45118 / #FFFFFF | Acciones principales |
| primary-soft | #FCE8D9 | Selecciones suaves |
| charcoal / on-charcoal | #252F36 / #FFFFFF | Texto, estructura y footer |
| surface-base | #F8F7F4 | Fondo general |
| surface / surface-secondary | #FFFFFF / #F0EEEA | Áreas funcionales |
| outline | #E1DED8 | Divisores |
| on-surface-secondary / muted | #626B70 / #6F777B | Texto de apoyo |
| success / fondo | #237A50 / #E7F4EC | Éxito |
| warning / fondo | #946200 / #FFF3D6 | Advertencia |
| error / fondo | #B93640 / #FCE9EB | Error |
| info / fondo | #28669C / #E8F1F8 | Información |

No usar blanco sobre naranja claro para texto normal. Verificar cada combinación real, incluidas transparencias fotográficas, foco, disabled y enlaces. No se certifica contraste de todas las plantillas mediante esta extracción. Los estados necesitan texto/icono además de color.

## Espacio y capas

Escala: 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px. Contenido público máximo 1320 px. Referencia de retícula 12 columnas escritorio, 8 tableta, 4 móvil; CSS Grid/Flex y contenido fluido, sin imponer columnas artificiales en formularios sencillos.

Niveles: 0 fondo; 1 estructura/header/banner/footer/sidebar; 2 contenido/formularios/tablas; 3 entidades; 4 contexto/alertas; 5 controles. Divisores y áreas abiertas antes de tarjetas anidadas. Radios 0 banners completos; 6–8 px controles, 12 px entidades, máximo 16 px destacados. Sombras solo para superficies superpuestas. No alturas fijas en contenido variable.

## Layouts y componentes

- Público: header, banner, contenido y footer.
- Propietario: header autenticado, banner compacto y navegación contextual, contenido y footer. Misma familia visual que el portal, sin sidebar administrativa.
- Operativo: sidebar adaptable, encabezado funcional, filtros/acciones y espacio de trabajo; sin banners fotográficos promocionales.

Una configuración de navegación por contexto/rol, rutas reales y estado activo. Menú móvil con nombre, foco, Escape y cierre al navegar. Formularios con label, ayuda, required semántico, error asociado, valores conservados y estado enviando. Tablas con encabezados, paginación y scroll local si hace falta. Diálogos con gestión de foco y retorno al activador. Estados de éxito solo tras operación efectiva.

## Contrato previsto de banners

`PageBanner`: título, descripción opcional, recurso local/punto focal, acciones, variante `hero | section | compact`, altura adaptable, metadatos alt y preferencia de movimiento. `HeroCarousel` usa la misma base y admite varias escenas, transición 600 ms, intervalo de referencia 7 s, anterior/siguiente/indicadores y pausa accesibles. Estructura estable, fotografía cover sin deformación. Pausa ante reducción de movimiento; contemplar foco, visibilidad y limpieza de temporizadores. Banners compactos en tareas para conservar espacio.

## Equipo mediante desplazamiento

Retrato grande y texto sincronizados, track con recorrido suficiente y composición sticky con offset del header; cálculo de progreso y número de médicos desde datos. Transiciones moderadas de opacidad/desplazamiento; ida y vuelta; final libera sección sin bloquear scroll. No reemplazar por grid/carrusel automático en escritorio. En móvil adaptar sin recorrido desproporcionado; con movimiento reducido mostrar estáticamente todos los perfiles. El código de referencia carece de pinning, por lo que se reconstruye esta parte.

## Contenido y responsive

Español, moneda NIO presentada como C$, fechas dd/mm/aaaa, horas de 12 h y zona America/Managua. Perros, gatos, conejos, aves, hámsteres, cobayas y tortugas según contexto; catálogos no limitados a perro/gato. Nombre, retrato, credenciales, misión, visión, tarifas y contacto de demostración identificados hasta confirmación.

Contacto solo dirección/ubicación/teléfono/correo. Horarios y redes confirmadas pueden figurar en el footer conforme al DOCX, fuera del apartado restringido. No inventar enlaces sociales ni datos reales.

Verificar todas las pantallas a 1920/1440/1280/1024/768/390/360 px, zoom, nombres largos, descripciones extensas, errores y filas numerosas. Los resultados ejecutados de fase 1 se registran en TESTING.md. No activar modo oscuro solo porque Tailwind contiene `darkMode: class`: el alcance visual provisto es claro y no hay tema oscuro aprobado.

## Componentes concretos de fase 1

PageBanner implementa título, descripción, variante, acciones e imagen opcional con punto focal; en esta fase se usa sin fotografía. HeroCarousel y VetStory continúan previstos para fase 2. La escala fluida conserva los extremos de referencia y la familia se sirve desde `@fontsource-variable/dm-sans`, sin peticiones Google Fonts. Licencias incluidas en `apps/web/public/licenses`.

La base visual `/base` permite revisar campos con validación local, avisos semánticos, botones/disabled, diálogo nativo, filtros, tabla con scroll local y paginación. No es una interfaz clínica ni recopila información real. Los ajustes menores de neutrales en bordes sirven al contraste de los controles, conservando la paleta institucional.

Durante la revisión se detectó que `#C45118` sobre el fondo cálido `#F8F7F4` solo alcanza 4.32:1 en enlaces de texto normal. Se conserva como acción primaria con texto blanco y se incorpora `--link: #A64110` para enlaces sobre superficies claras/cálidas. `--control-outline: #858C90` distingue límites de campos y botones secundarios; `--outline` original queda para divisores. No se cambia el naranja de identidad.

## Componentes públicos de fase 2

`HeroCarousel` comparte la familia `.page-banner`, tokens, variantes y acciones del banner público/propietario. Tres fotografías locales con overlay direccional, controles de 44 px, pausa persistente por foco, pausa temporal por hover/visibilidad y rotación desactivada al reducir movimiento. Los banners secundarios utilizan `PageBanner` con foto, punto focal y leyenda ilustrativa; las tareas conservan la variante compacta.

`VetStory` presenta una composición sticky a partir de 1024 px y 600 px de alto, con retrato/texto sincronizados, transición de opacidad de 450 ms, indicadores manuales y progreso vinculado al scroll mediante requestAnimationFrame. Su recorrido depende del número de perfiles. Móvil, ventanas más bajas y movimiento reducido usan una secuencia estática completa; no una cuadrícula que reemplace la narrativa de escritorio.

Servicios y equipo tienen filtros de botones con estado `aria-pressed`, recuento anunciado y destinos de detalle. Los avisos de demostración acompañan tarifas, perfiles, opiniones e información institucional. Las imágenes se sirven localmente con tamaños responsive y dimensiones declaradas; `height: auto` permite que las proporciones CSS sustituyan el tamaño intrínseco sin deformación.
