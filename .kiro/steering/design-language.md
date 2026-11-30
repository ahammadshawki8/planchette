---
inclusion: fileMatch
fileMatchPattern:
  - 'apps/**/*.tsx'
  - 'apps/**/*.css'
---

# Design language

Concept: an engraved Victorian spirit board built for clarity. The board is the hero. No marketing
layouts, no card grids.

## Color tokens (CSS custom properties)

Define these in `apps/seance/src/index.css` and import in Possession as needed.

```css
:root {
  --color-ink: #0d0a07; /* deep ink background */
  --color-board: #e8dcc8; /* bone/parchment board surface */
  --color-board-shadow: #c9b99a; /* board engraving shadow */
  --color-brass: #a07840; /* aged brass accent (borders, rings) */
  --color-brass-hover: #c09050; /* brass on hover/focus ring */
  --color-focus: #7ecfb0; /* spectral teal: planchette focus glow */
  --color-text-on-ink: #e8dcc8; /* body text on the dark background */
  --color-text-on-board: #1a1208; /* board glyph text */
}
```

Calm mode overrides (`data-mode="calm"` on `<body>`):

```css
[data-mode='calm'] {
  --color-ink: #000000;
  --color-board: #f5f0e8;
  --color-focus: #00cc88; /* higher contrast spectral */
}
```

Do not introduce additional color variables without a documented rationale.

## Typography

- **UI text, labels, compose bar, settings:** `@fontsource/atkinson-hyperlegible` (already a
  dependency of `@planchette/seance`). Import once in `index.css`.
- **Board glyphs, section headings, the word PLANCHETTE:** a display serif. Use Cormorant Garamond
  or IM Fell English loaded from Google Fonts or a self-hosted subset. Apply `font-display: swap`.
- Base font size: `1rem` = 16px minimum. Board glyphs at 2rem minimum; readable from 2 meters at
  full-screen.
- Do not use `font-weight` lower than 400 on the board.

## Layout

- The board fills the viewport. `min-height: 100dvh`.
- The compose bar is fixed at the bottom. Minimum 64px tall.
- Settings live in a side drawer (not a modal, not a full page).
- No centered single-card hero. No multi-column marketing layout.

## Motion

- Planchette movement: `transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)` (spring
  overshoot approximation).
- Focus glow: `transition: box-shadow 120ms ease-out`.
- These are the only animations on the main board.
- Always wrap animations in `@media (prefers-reduced-motion: no-preference)`. Under
  `prefers-reduced-motion: reduce` or `data-mode="calm"`, all transitions are `0ms`.

## Contrast targets

- AA minimum everywhere (WCAG 2.2). Board text on `--color-board` must meet AAA (7:1).
- Never use `--color-brass` as a text color on `--color-ink` without verifying contrast first.

## Icons

- Lucide line icons only (consistent stroke weight 2px at 24px).
- The favicon is a custom planchette silhouette SVG in `apps/seance/public/favicon.svg`.
- No emoji. No sparkle or generic "AI" icons.

## Banned patterns

- Purple or blue gradients anywhere.
- Glassmorphism (`backdrop-filter: blur` as a card style).
- Default component library (shadcn, MUI, Chakra, Ant Design) styling or layout.
- Generic "Get started" hero or centered landing card.
- Stock 3D blobs or illustrated mascots.
- Sparkle icons as a signal for AI features.
