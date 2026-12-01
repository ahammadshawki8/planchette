# Board Specification Format

This folder contains one-page markdown specs for single-switch scanning boards. Each spec is read by the `board-smith` custom agent, which generates a working `BoardDefinition` TypeScript file, registers it, writes tests, and verifies contrast and safety rules.

## File naming

`<board-id>.md` where `<board-id>` is a URL-safe identifier (lowercase, hyphens only, e.g. `voodoo`, `pain-map`, `quick-yes-no`).

## Format

````markdown
# <Board Title>

**Purpose:** One-sentence description of what this board is for and who uses it.

## Slots

A table with columns:

| Candidate ID  | Label   | Kind    | Position (x, y) | Group |
| ------------- | ------- | ------- | --------------- | ----- |
| body:head     | HEAD    | phrase  | 50, 15          | body  |
| body:chest    | CHEST   | phrase  | 50, 35          | body  |
| level:1       | 1       | phrase  | 10, 70          | level |
| level:5       | 5       | phrase  | 50, 70          | level |
| kind:sharp    | Sharp   | phrase  | 20, 90          | kind  |
| control:SPEAK | GOODBYE | control | 90, 90          | -     |

- **Candidate ID:** unique, kebab-case, prefixed with a category (e.g. `body:`, `level:`, `kind:`)
- **Label:** displayed text (uppercase for glyphs, sentence case for words)
- **Kind:** one of `char`, `control`, `word`, `phrase`
- **Position:** x and y as percent of the board box (0..100), comma-separated
- **Group:** optional grouping hint (e.g. `body`, `level`, `kind` for multi-step selection); use `-` when none

## Compose Rule

A plain-English description of how to turn a sequence of selections into the sentence to speak.

Example:

> When the user selects a body region, a pain level, and a kind, compose: "My <region> hurts, <level> out of 10, <kind>."
> If only a body region is selected, compose: "My <region> hurts."
> If BACKSPACE is pressed, remove the last selection.

The agent will implement this as a TypeScript function:

```ts
compose: (selections: string[]) => string;
```
````

## Safety Notes

A checklist:

- [ ] All text meets 4.5:1 contrast minimum (WCAG AA)
- [ ] No flashing or rapid motion
- [ ] Labels are unambiguous and literal (no medical jargon without plain explanation)
- [ ] Every slot is reachable by scanning (no pointer-only targets)
- [ ] SPEAK control is included (required)
- [ ] BACKSPACE control is included (optional but recommended)

## Example: Voodoo (ICU Pain Map)

See `voodoo.md` in this folder for a complete example.

---

## What the board-smith agent does

Given `.kiro/boards/<id>.md`:

1. Parses the spec
2. Writes `apps/seance/src/boards/<id>.ts` with a `BoardDefinition` export
3. Registers it in `apps/seance/src/boards/index.ts`
4. Adds i18n strings to `apps/seance/src/i18n/en.ts`
5. Writes `apps/seance/tests/boards/<id>.test.ts`:
   - Every slot renders
   - Compose produces the expected sentence for sample inputs
   - Contrast check (all labels meet 4.5:1 on `--color-surface`)
   - No flashing animations
6. Runs `npm run check --workspace @planchette/seance` and shows the output
7. Does NOT commit (the reviewer commits after verification)

---

## Limitations

- Position coordinates are static (no responsive breakpoints or dynamic layout)
- Compose logic is pure: no async, no side effects, no fetch calls
- Maximum 50 slots per board (chooser performance constraint)
- Labels are plain text only (no images, no SVG icons)
