---
name: "El Flaco — Sistema de Diseño Veterinario"
description: "Sistema de diseño editorial contemporáneo y cálido para Clínica y Farmacia Veterinaria El Flaco en Chinandega, Nicaragua."
---

## Overview

**Clínica y Farmacia Veterinaria El Flaco** combina el rigor de una interfaz clínica de salud moderna con la cercanía y calidez de una clínica veterinaria de confianza en Chinandega, Nicaragua.

La dirección artística se apoya en el **Diseño Editorial Contemporáneo** y el **Minimalismo Funcional**: superficies cálidas neutras (`#F8F7F4`), blanco limpio para lectura y trabajo (`#FFFFFF`), azul carbón (`#252F36`) para estructura tipográfica y contraste, y naranja institucional (`#E86F25` / `#C45118`) usado con precisión como acento de identidad y acción principal.

### Principios y restricciones (Do's and Don'ts)
- **Do:** Usar la tipografía **DM Sans** en toda la aplicación, estableciendo jerarquía mediante tamaño, peso, interlineado y espacio en blanco.
- **Do:** Organizar las interfaces por niveles de contenedores (Nivel 0 base neutra, Nivel 1 estructural/banners sin bordes redondeados, Nivel 2 áreas de trabajo abiertas con divisores sutiles, Nivel 3 tarjetas solo para entidades independientes, Nivel 4 contextual, Nivel 5 controles).
- **Do:** Usar iconos lineales de **Lucide** con grosor y tamaño uniformes, únicamente cuando aporten claridad funcional.
- **Don't:** No usar degradados decorativos, glassmorphism (`backdrop-blur`), sombras exageradas, bordes excesivamente redondeados ni iconos dentro de círculos en todos los componentes.
- **Don't:** No construir toda la interfaz con tarjetas repetitivas ni agregar etiquetas decorativas encima de todos los títulos.
- **Don't:** No usar texto blanco sobre fondos naranjas claros ni usar el naranja para representar estados semánticos del sistema.

## Colors

La jerarquía cromática sigue una distribución orientativa de 40% fondos generales neutros, 25% superficies blancas, 20% azul carbón y elementos estructurales, 10% naranja de identidad y 5% naranja suave y detalles complementarios.

- **Naranja principal (`brand-orange`):** `#E86F25` para identidad de marca, indicadores activos y detalles gráficos.
- **Naranja profundo (`primary`):** `#C45118` para botones principales, enlaces destacados y controles activos que requieren contraste WCAG AA con texto blanco.
- **Naranja suave (`primary-soft`):** `#FCE8D9` para selecciones, fondos contextuales y destacados de baja intensidad.
- **Azul carbón (`charcoal`):** `#252F36` para títulos, texto principal, navegación interna, footer y superficies de contraste.

```yaml
colors:
  brand-orange: "#E86F25"
  brand-orange-soft: "#F49B59"
  primary: "#C45118"
  on-primary: "#FFFFFF"
  primary-soft: "#FCE8D9"
  on-primary-soft: "#252F36"
  charcoal: "#252F36"
  on-charcoal: "#FFFFFF"
  surface-base: "#F8F7F4"
  surface: "#FFFFFF"
  surface-secondary: "#F0EEEA"
  outline: "#E1DED8"
  on-surface: "#252F36"
  on-surface-secondary: "#626B70"
  on-surface-muted: "#6F777B"
  success: "#237A50"
  success-bg: "#E7F4EC"
  warning: "#946200"
  warning-bg: "#FFF3D6"
  error: "#B93640"
  error-bg: "#FCE9EB"
  info: "#28669C"
  info-bg: "#E8F1F8"
  inactive: "#687178"
```

## Typography

**DM Sans** es la única familia tipográfica en toda la aplicación (portal público, banners, autenticación, portal del propietario, paneles internos, formularios, tablas y documentos). Todos los tamaños superiores a `32px` cuentan con su alternativa `-mobile` para garantizar legibilidad y proporción en pantallas pequeñas.

Icons: Lucide

```yaml
typography:
  hero-display:
    fontFamily: "DM Sans"
    fontSize: 60px
    fontWeight: 700
    lineHeight: 66px
    letterSpacing: -1.2px
  hero-display-mobile:
    fontFamily: "DM Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.6px
  page-title:
    fontFamily: "DM Sans"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 50px
    letterSpacing: -0.8px
  page-title-mobile:
    fontFamily: "DM Sans"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  section-title:
    fontFamily: "DM Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.6px
  section-title-mobile:
    fontFamily: "DM Sans"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.4px
  subtitle:
    fontFamily: "DM Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.3px
  content-heading:
    fontFamily: "DM Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  body-lg:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  nav-label:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  button-label:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  caption:
    fontFamily: "DM Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  micro:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

El sistema utiliza una retícula de **12 columnas** en escritorio (ancho máximo de contenido `1320px` en el portal público), **8 columnas** en tableta y **4 columnas** en móvil. La escala de espaciado sigue exactamente los pasos `4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px` para comunicar relación jerárquica entre elementos y secciones.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 40px
  4xl: 48px
  section-sm: 64px
  section-md: 80px
  section-lg: 96px
```

## Elevation & Depth

La profundidad se construye mediante **capas tonales y divisores discretos** (`#E1DED8`), evitando sombras decorativas. El nivel 0 (`#F8F7F4`) y los niveles 1 y 2 (`#FFFFFF`, `#F0EEEA`, `#252F36`) no llevan sombras. Las sombras suaves y contenidas se reservan exclusivamente para modales, menús desplegables y elementos superpuestos.

## Shapes

Radios moderados y funcionales según la jerarquía del contenedor: sin redondeado en banners de ancho completo (`0px`), radios discretos en campos y botones (`6px`–`8px`), tarjetas de entidad (`12px`) y un máximo de `16px` en componentes destacados.

```yaml
rounded:
  none: 0px
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Las transiciones son sobrias, fluidas y respetan `prefers-reduced-motion`. Las principales experiencias animadas son los banners dinámicos (crossfade cada 7 segundos con pausa y controles manuales) y la presentación scroll-driven del equipo veterinario. Los controles interactivos responden de forma inmediata mediante cambios de color y opacidad sin animar propiedades de layout.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  banner-fade:
    duration: 600ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  scroll-reveal:
    duration: 450ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

El tono de **El Flaco** es cercano, claro y profesional: habla con calidez sobre el cuidado animal sin caer en diminutivos excesivos ni lenguaje infantil. Toda la interfaz se redacta en español con formatos de Nicaragua: moneda en córdobas (`C$`), fechas en formato `dd/mm/aaaa` y horarios en formato de 12 horas (`a. m.` / `p. m.`). Los botones utilizan verbos de acción concretos (`Agendar cita`, `Conocer servicios`, `Ver perfil`) y los datos provisionales se identifican claramente como demostración.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Banner** → `@components/banner.html` — `banner-info`, `banner-with-action`, `banner-dismissible`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
