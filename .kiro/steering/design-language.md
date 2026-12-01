---
inclusion: fileMatch
fileMatchPattern:
  - 'apps/**/*.tsx'
  - 'apps/**/*.css'
  - 'apps/**/*.svg'
  - 'apps/**/*.html'
---

# Design language

Source of truth: the owner's brand poster `assets/brand/poster.png` (Plan.md Section 13).

Concept: a spirit board at night, lit by one ember. The board is the hero. Spooky through
atmosphere (darkness, warm candlelight, a faint ghost and cobweb at the edges), never through gore,
jump scares or flicker. No marketing layouts, no card grids.

## Brand

- Name: Planchette. Tagline: "Where Every Blink Becomes a Conversation."
- Tagline styling: line 1 "Where Every Blink" in `--color-mauve`, line 2 "Becomes a Conversation." in
  the ember gradient (`background-clip: text`), with a thin ember swoosh underneath. Landing and
  judge tour only, never on the patient board.
- Logo mark: an upward-pointing equilateral triangle with heavily rounded corners (corner radius
  about 22% of the side), filled with the ember gradient running from `--color-ember-light` at the
  top right to `--color-ember-deep` at the bottom left. A circular window cut out of it, centered
  horizontally, its center at about 58% of the height from the top, diameter about 24% of the width,
  showing the background through it. It reads as a planchette.
- Wordmark: "Planchette" in Outfit 700, `--color-text`, to the right of the mark, cap height about
  equal to 60% of the mark height.
- The favicon (`apps/seance/public/favicon.svg`) is the logo mark alone, as an inline-gradient SVG.

## Color tokens (CSS custom properties)

Define these in `apps/seance/src/index.css`; Possession imports the same tokens.

```css
:root {
  --color-night: #08060a; /* page background */
  --color-surface: #141019; /* board and drawer surface */
  --color-border: #2a2130; /* hairlines, engraved rings */
  --color-ghost: #2c212e; /* ghost watermark, cobweb strokes */
  --color-ember-deep: #fe690e;
  --color-ember: #fe7a22; /* planchette, focus, primary action */
  --color-ember-light: #ffa23a;
  --gradient-ember: linear-gradient(135deg, var(--color-ember-deep), var(--color-ember-light));
  --color-mauve: #a795a7; /* secondary text, tagline line 1 */
  --color-text: #fcfbfc; /* primary text and board glyphs */
  --color-on-ember: #08060a; /* text on ember buttons */
  --glow-ember: 0 0 0 3px var(--color-ember), 0 0 24px 4px rgb(254 122 34 / 45%);
}
```

Calm mode overrides (`data-mode="calm"` on `<html>`): pure contrast, no ornament.

```css
[data-mode='calm'] {
  --color-night: #000000;
  --color-surface: #000000;
  --color-border: #ffffff;
  --color-text: #ffffff;
  --color-mauve: #e0d6e0;
  --gradient-ember: linear-gradient(var(--color-ember-light), var(--color-ember-light));
  --glow-ember: 0 0 0 4px var(--color-ember-light);
}
```

Do not introduce additional color variables without a documented rationale. The ember gradient is
the only gradient in the product.

## Typography

- UI text, labels, compose bar, settings: Atkinson Hyperlegible (`@fontsource/atkinson-hyperlegible`).
- Wordmark, headings and board glyphs: Outfit, weights 600 and 700, self-hosted via
  `@fontsource/outfit` with `font-display: swap`.
- Base font size 16px minimum. Board glyphs 2rem minimum; readable from 2 meters full-screen.
- No font weight below 400 anywhere on the board.

## Layout

- The board fills the viewport (`min-height: 100dvh`) on `--color-night`.
- The compose bar is fixed at the bottom, minimum 64px tall.
- Settings live in a side drawer (not a modal, not a full page).
- Ornament (ghost watermark at about 6% opacity, one cobweb in a top corner drawn with thin
  `--color-ghost` strokes) sits behind content, is `aria-hidden`, and never overlaps a target.
- No centered single-card hero. No multi-column marketing layout.

## Motion

- Planchette movement: `transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)` with the
  `--glow-ember` shadow. Movement starts within 100ms of a chooser state change.
- Focus glow: `transition: box-shadow 120ms ease-out`.
- The ghost watermark may drift slowly (20s+ cycle) on the landing and judge tour only.
- Wrap animations in `@media (prefers-reduced-motion: no-preference)`. Under
  `prefers-reduced-motion: reduce` or calm mode, all transitions are 0ms and all ornament is hidden.
- No flashing or flicker effects of any kind (seizure safety, WCAG 2.3.1).

## Contrast targets

- AA minimum everywhere (WCAG 2.2). Board glyphs AAA (7:1): `--color-text` on `--color-surface`.
- `--color-mauve` is for text at 16px+ only. Text on ember buttons uses `--color-on-ember`.

## Icons

- Lucide line icons only (stroke 2px at 24px).
- No emoji. No sparkle or generic "AI" icons.

## Banned patterns

- Purple or blue gradients anywhere (the only gradient is ember orange).
- Glassmorphism (`backdrop-filter: blur` as a card style).
- Default component library (shadcn, MUI, Chakra, Ant Design) styling or layout.
- Generic "Get started" hero or centered landing card.
- Stock 3D blobs, cartoon mascots on the board, skulls or gore.
- Sparkle icons as a signal for AI features.
- Spooky wording in patient-facing messages or quick phrases.
