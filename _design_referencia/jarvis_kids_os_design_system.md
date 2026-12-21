---
name: "Jarvis Kids OS"
description: "Modern educational toy design system for 4-year-old pre-readers, featuring soft light surfaces, 24px rounded corners, giant 72px+ touch targets, and joyful color-coded worlds."
---

## Overview

Jarvis Kids OS is a tactile, modern educational toy interface designed specifically for a 4-year-old child who cannot read yet. The personality is warm, encouraging, playful, and crystal-clear. Every interaction relies on oversized iconography, distinct color-coded worlds, and chunky pressable surfaces rather than dense text.

The visual style blends **Tactile Toy Skeuomorphism** (chunky 24px corners, pressable 3D-feel bottom edges, generous >=72px hit targets) with **Clean Modern Light Surfaces** (soft off-white canvas, zero visual clutter, strict 16px grid gaps, and zero overlapping elements). Inner screens always feature a fixed 72px top bar with a giant Back button so a young child never gets lost.

## Colors

The palette pairs a bright, cheerful Cobalt Blue primary with Sunny Amber and Mint Green accents over a soft, eye-friendly light canvas (`#F9F9FF`). Color is always paired with distinct icons and shapes so pre-readers can recognize every world at a glance.

- **Primary & Worlds:** Cobalt Blue (`primary`) anchors the Jarvis voice assistant and core navigation, while Sunny Amber (`secondary`), Mint Green (`tertiary`), Berry Pink (`berry`), and Grape Purple (`grape`) distinguish each play world.
- **Surfaces:** Soft off-white `surface` (`#F9F9FF`) and pure white `surface-container-lowest` (`#FFFFFF`) keep the interface bright, calm, and glare-free.

```yaml
colors:
  berry: "#C2185B"
  on-berry: "#FFFFFF"
  berry-container: "#FCE4EC"
  on-berry-container: "#880E4F"
  grape: "#6D28D9"
  on-grape: "#FFFFFF"
  grape-container: "#EDE9FE"
  on-grape-container: "#4C1D95"
  sun-container: "#FFF3D6"
  on-sun-container: "#684000"
  sky-container: "#E3EEFF"
  on-sky-container: "#003B82"
  mint-container: "#DCFCE7"
  on-mint-container: "#005236"
  light:
    primary: "#0057B9"
    on-primary: "#FFFFFF"
    primary-container: "#1D6FE0"
    on-primary-container: "#FAF9FF"
    secondary: "#855300"
    on-secondary: "#FFFFFF"
    secondary-container: "#FEA619"
    on-secondary-container: "#684000"
    tertiary: "#006746"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#00835A"
    on-tertiary-container: "#E8FFEF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F9F9FF"
    on-background: "#191B22"
    surface: "#F9F9FF"
    surface-dim: "#D8D9E3"
    surface-bright: "#F9F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FD"
    surface-container: "#ECEDF7"
    surface-container-high: "#E6E8F1"
    surface-container-highest: "#E1E2EC"
    on-surface: "#191B22"
    surface-variant: "#DEE2F2"
    on-surface-variant: "#424753"
    outline: "#727785"
    outline-variant: "#C2C6D6"
    inverse-surface: "#2E3038"
    inverse-on-surface: "#EFF0FA"
    inverse-primary: "#ADC6FF"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#ADC6FF"
    on-primary: "#002E69"
    primary-container: "#1D6FE0"
    on-primary-container: "#FAF9FF"
    secondary: "#FFB95F"
    on-secondary: "#472A00"
    secondary-container: "#EE9800"
    on-secondary-container: "#5B3800"
    tertiary: "#4EDEA3"
    on-tertiary: "#003824"
    tertiary-container: "#00835A"
    on-tertiary-container: "#E8FFEF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#10131A"
    on-background: "#E1E2EC"
    surface: "#10131A"
    surface-dim: "#10131A"
    surface-bright: "#363941"
    surface-container-lowest: "#0B0E15"
    surface-container-low: "#191B22"
    surface-container: "#1D2027"
    surface-container-high: "#272A31"
    surface-container-highest: "#32353C"
    on-surface: "#E1E2EC"
    surface-variant: "#424753"
    on-surface-variant: "#C2C6D6"
    outline: "#8C909F"
    outline-variant: "#424753"
    inverse-surface: "#E1E2EC"
    inverse-on-surface: "#2E3038"
    inverse-primary: "#005BC1"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Boogaloo** brings friendly, bouncy toy-box character to screen titles and big world labels, while **Capriola** offers soft, rounded, ultra-legible letterforms for single-word button labels and star counters. **Sometype Mono** is reserved for numeric timers or parent PIN codes.

Because the primary user is 4 years old and cannot read, text is kept to **at most 1 short word per button** and always accompanies a large, unmistakable icon or illustration.

```yaml
typography:
  display-lg:
    fontFamily: "Boogaloo"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 46px
    letterSpacing: 0px
  display-lg-mobile:
    fontFamily: "Boogaloo"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 38px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Boogaloo"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Boogaloo"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Capriola"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Capriola"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Capriola"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Capriola"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.2px
  body-md:
    fontFamily: "Capriola"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  mono-lg:
    fontFamily: "Sometype Mono"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 1px
```

## Layout & Spacing

Designed primarily for **mobile portrait (`390x844px`)** with zero overlapping elements and clean CSS Grid / Flexbox layouts.

- **Fixed Top Bar:** Always `72px` tall (`min-h-[72px]`). On the home screen it holds the Jarvis Kids OS badge and star balance; on all inner screens it holds a giant Back button (`>= 72px` wide/tall hit area) and the screen title.
- **Touch Targets:** Every interactive button, card, and world tile MUST be at least `72px` (`min-h-[72px]`, `min-w-[72px]`) so small fingers can tap effortlessly.
- **Grid & Gaps:** All cards and world grids use `16px` (`gutter-md`) spacing between items and `16px` (`page-margin`) horizontal padding.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  page-margin: 16px
  touch-min: 72px
```

## Elevation & Depth

Depth is achieved through **Tactile Toy Layering** rather than heavy drop shadows or glassmorphism:
- Cards and buttons sit on `surface-container-lowest` (`#FFFFFF`) or soft pastel world containers (`sky-container`, `sun-container`, `mint-container`, `berry-container`, `grape-container`) over the `surface` (`#F9F9FF`) background.
- Interactive toy buttons use a crisp 2px outline (`outline-variant`) paired with a solid `border-b-4` bottom lip (`shadow-sm`) that depresses (`active:translate-y-0.5 active:border-b-2`) on tap, giving physical feedback like a real toy block.
- Never use backdrop blur or overlapping floating elements.

## Shapes

Generous, friendly rounded corners define the entire interface. Standard cards, world tiles, and giant buttons use `24px` (`rounded-lg`) corners, while pill badges and voice buttons use `full` (`9999px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 16px
  md: 20px
  lg: 24px
  xl: 32px
  full: 9999px
```

## Motion & Micro-interaction

Motion is joyful, immediate, and physically grounded:
- Tapping any giant button or world card produces an instant springy press (`100ms`), giving immediate visual confirmation to a 4-year-old.
- Voice waves on the Jarvis button pulse gently only when active, and screen transitions decelerate smoothly (`250ms`).
- Honour `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language:** Portuguese (Brazil), crafted for a 4-year-old pre-reader (and parents in the protected panel).
- **1-Word Rule:** Every child-facing button or world tile has **at most 1 short word** (e.g., `Jogos`, `Dinos`, `Bichos`, `Livros`, `Poupy`, `Prêmios`, `Falar`, `Voltar`), paired with a large, expressive icon.
- **Tone:** Cheerful, warm, encouraging, and concrete—never abstract or wordy.
- **Numbers:** Star balances and timers use clear tabular numerals paired with a star or clock icon.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
