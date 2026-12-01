# Single-Switch Board Design Principles

This document defines the core rules for building accessible, safe, and usable single-switch scanning boards with the planchette skeleton.

## The One-Signal Constraint

Every feature must be operable with **exactly one input event**: a blink, a keypress, or one physical switch activation.

What this means in practice:

- No feature requires simultaneous key presses (no Ctrl+Z, no Shift+click)
- Multi-step flows are allowed; each step takes a single activation
- Keyboard/switch mode is always available without a camera or eye tracker
- Never disable keyboard navigation in favor of pointer-only or gesture-only flows

## Probability-Balanced Scanning

The chooser (from `@planchette/core`) partitions candidates into groups by probability and scans through them. High-probability groups get highlighted first. Within a group, one dwell cycle chooses all members.

Design your board to work with this:

- Assign realistic scores to candidates (not all equal, unless you want uniform scanning)
- Group related choices (e.g. body regions, pain levels) so the user can narrow down in steps
- Do not create boards with more than 50 slots (chooser performance constraint)

## Undo is Mandatory

After every selection, an undo is available for at least one full dwell cycle (the `undo_window` phase). This is enforced by the engine.

Your board must:

- Include a BACKSPACE control (or equivalent) that removes the last selection
- Never auto-proceed or auto-speak without explicit confirmation
- Provide a way to cancel a pending action (e.g. a speak confirmation)

## Two-Step Confirm for Irreversible Actions

Speaking, sending a message, or executing a command requires two deliberate selections:

1. The user selects the action (e.g. SPEAK)
2. The board enters a confirmation state (e.g. "Select again to speak")
3. The user selects the same control again to confirm

Canceling is always available: wait 3 dwell cycles without selecting, or select BACKSPACE.

This is built into the engine for SPEAK. If your board has other irreversible actions, implement the same pattern.

## Calm Mode

Calm mode is a user-selectable setting that removes all ornament, motion, and decorative color. It is not a replacement for accessibility features; it is a preference.

Your board must:

- Respect the `data-mode="calm"` attribute on `<html>`
- Use only high-contrast colors in calm mode (see design-language.md)
- Set all CSS transitions to 0ms
- Hide all decorative elements (ornament, gradients, shadows)

Calm mode is tested in every E2E scenario.

## No Flashing

No element may flash or flicker at a rate of 3 Hz or more (WCAG 2.3.1 Level A, seizure safety). This is a hard rule with no exceptions.

What this means:

- No CSS animations with duration under 300ms (333ms minimum for 3 Hz)
- No rapid opacity changes (e.g. a blink or pulse effect)
- No strobing backgrounds or borders

The focus glow transition is 120ms, which is safe (8.3 Hz threshold is for large areas; small highlights are exempt under WCAG).

## Accessibility Checklist for Custom Boards

Before submitting a board:

- [ ] All text meets 4.5:1 contrast ratio minimum (7:1 for board glyphs, WCAG AAA)
- [ ] Every slot is reachable by scanning (no pointer-only targets)
- [ ] Keyboard navigation works (Tab reaches the board switcher, Escape closes drawers)
- [ ] Screen reader announces selections in the live region
- [ ] Reduced motion is respected (`prefers-reduced-motion: reduce`)
- [ ] Calm mode renders correctly
- [ ] No flashing or rapid motion
- [ ] Labels are unambiguous and literal (no jargon without plain explanation)
- [ ] SPEAK and BACKSPACE controls are present
- [ ] The board works at 200% zoom (WCAG 1.4.4)

## Medical and Safety Copy Rules

No board copy may:

- Say "medical device", "clinical tool", "diagnose", or "treat"
- Make outcome claims without citing a benchmark or published study
- Use medical jargon without a plain English explanation nearby

Write "communication aid" instead of "medical device". Write "hurts" instead of "pain level" or "pain score" (the Voodoo board does this).

## Testing Your Board

Every generated board must pass:

- Unit tests: unique IDs, valid positions, expected compose output
- Property tests: `compose()` does not throw for any subset of selections
- Contrast check: all labels meet 4.5:1 on `--color-surface`
- Flashing check: no animations under 300ms
- E2E test: select slots, confirm, verify spoken output

The `board-smith` agent generates these tests automatically.

## Performance Constraints

- Maximum 50 slots per board (chooser performance; above this, dwell cycles grow too long)
- Compose function must be pure and fast (no async, no fetch, no side effects)
- Slot positions are static (no responsive breakpoints or dynamic layout)

## Privacy and Offline

When privacy mode is enabled:

- No data leaves the device (no fetch calls to `/api/phrases` or `/api/transcribe`)
- The phrase model falls back to local char + word models only
- Nothing is persisted to any server log

Your board should work offline and in privacy mode. Do not depend on a network call to function.

## Summary

The planchette skeleton is not a component library or a form builder. It is a prediction-driven chooser that scans through probability-ranked groups. Build boards that work with this: realistic scores, grouped choices, unambiguous labels, and mandatory undo.
