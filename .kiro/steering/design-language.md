---
inclusion: fileMatch
fileMatchPattern:
  - 'apps/**/*.tsx'
  - 'apps/**/*.css'
  - 'apps/**/*.svg'
  - 'apps/**/*.html'
---

# Design language

Source of truth: the brand poster `assets/brand/poster.png` and the tokens in
`apps/seance/src/index.css`. Possession uses the same tokens, scoped under `[data-possession]` in
`apps/possession/ui/src/tokens.css`.

Concept: a spirit board at night, lit by one ember. The board is the hero. Spooky through
atmosphere (black, warm ember light, soft motion, quiet ambient sound), never through gore, jump
scares or flicker. Minimal and modern: no flames, no glowing text, no marketing layouts.

## Brand

- Name: Planchette. Tagline (poster, README and video only, never in the app): "Where Every Blink
  Becomes a Conversation."
- Logo mark: an upward-pointing triangle with rounded corners, filled with the ember gradient, with
  a round window cut out of it. It reads as a planchette. The favicon is the mark alone.
- Wordmark: "Planchette" in Outfit 700 next to the mark.
- Guide: Wisp, a small white ghost in a violet witch hat with an ember planchette emblem and a wand
  (`apps/seance/src/guide/Ghost.tsx`). Wisp greets, gives the tour and then sits in a corner. Wisp
  never sits on the board itself and never covers a target.

## Color tokens

```css
:root {
  --ink: #000; /* page background */
  --velvet: #0b0909; /* panels */
  --velvet-raised: #151112;
  --line: #262021; /* hairlines */
  --line-strong: #3b3133;
  --bone: #f0e7d7; /* primary text and board glyphs */
  --ash: #8f8689; /* secondary text */
  --ember: #ff7a1a; /* the one accent: the group that can be picked now, primary actions */
  --ember-light: #ffa64d;
  --ember-deep: #e2530a;
  --on-ember: #170b02; /* text on ember buttons */
  --danger: #ff6b5e;
}
```

Calm mode (`data-mode="calm"` on `<html>`) is quiet and peaceful, not spooky: soft slate
(`--ink: #12171b`) instead of black, a sage accent (`--ember: #8fcfb9`) instead of ember, no
ornament and no motion. The ambience switches to a warm, major-key bed.

Do not add color variables without a documented reason. The ember gradient is the only gradient
(Wisp's hat is the single violet exception, so it reads against black).

## Typography

- UI text: Atkinson Hyperlegible Next (`--font`).
- Wordmark, headings and board glyphs: Outfit (`--font-display`).
- Base size 16px minimum; board glyphs scale with the board and stay readable from 2 meters.
- No weight below 400 on the board. Buttons never wrap (`white-space: nowrap`).

## Layout

- Three symmetric columns: saved phrases (with the camera below them in blink mode), the board,
  and suggestions (three sentence rows, five word rows).
- Rows are fixed slots: an empty slot keeps its place so nothing moves while someone scans.
- Settings live in a side drawer; setup is a single dialog; the tour is a spotlight over the app.

## Motion

- Easing: `--glide` (cubic-bezier(0.22, 1, 0.36, 1)) for movement, `--ease` for fades,
  `--spring` only for small pops.
- The planchette glides between targets (about 620 ms), leans into its travel and leaves a faint
  trail; a ripple marks each choice.
- Entrances stagger only on first load, never on every update.
- Under `prefers-reduced-motion: reduce` or calm mode, transitions are instant and ornament is
  hidden.
- No flashing or flicker of any kind (WCAG 2.3.1). Never animate between box-shadow lists of
  different lengths (it can flash a full-screen color).

## Sound

- Ambient music is generated live with Web Audio (no audio files), quiet, and ducks under speech.
- Wisp talks in a short, soft murmur while the tour types; only one line plays at a time.
- Both can be turned off in Settings, Sound.

## Contrast targets

- AA minimum everywhere (WCAG 2.2). Board glyphs AAA (7:1): `--bone` on `--velvet`.
- `--ash` is for text at 14px and up. Text on ember buttons uses `--on-ember`.

## Icons

- Lucide line icons only. No emoji. No sparkle or generic "AI" icons.

## Banned patterns

- Purple or blue gradients on surfaces, glassmorphism cards, default component-library styling.
- Generic "Get started" heroes or centered landing cards.
- Flames, glowing text, skulls or gore.
- Spooky wording in patient-facing messages or quick phrases.
