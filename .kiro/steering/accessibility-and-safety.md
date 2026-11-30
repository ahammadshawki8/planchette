---
inclusion: fileMatch
fileMatchPattern:
  - 'apps/**'
  - 'packages/planchette-core/src/**'
---

# Accessibility and safety

## Accessibility standard

WCAG 2.2 Level AA is the minimum. Board glyph text targets AAA (7:1 contrast ratio).

Run `axe-core` in every Playwright e2e test. Zero serious or critical violations allowed.

## Single-switch operability (the core constraint)

Every feature must be operable with exactly one input event. This means:

- No feature requires simultaneous key presses (no Ctrl+Z, no Shift+click).
- Multi-step flows are allowed; each step takes a single activation.
- Keyboard/switch mode (Space or configurable key) is always available, without a camera.
- Never disable keyboard navigation in favor of pointer-only or gesture-only flows.

## Keyboard mode

Keyboard mode is always available and must be tested before every release. The Playwright e2e suite
includes a keyboard-only pass for the full compose-and-speak flow.

## Reduced motion

Wrap every CSS animation and transition in `@media (prefers-reduced-motion: no-preference)`.
Under `prefers-reduced-motion: reduce`, all durations are 0ms.

Calm mode (`data-mode="calm"` on `<body>`) also removes all transitions and ornamental color. It
is a user-selectable setting, not an accessibility replacement.

## Confirmation and undo invariants

These are product invariants enforced in `planchette-core` and in every app:

1. Nothing is spoken, sent, or executed without explicit confirmation. The AI suggests; the user
   decides.
2. After every selection, an undo is available for at least one full dwell cycle.
3. SPEAK requires a confirm step (a second deliberate selection). It never fires on the first pass.
4. In Possession, every ACP permission request appears as a YES/NO board choice. The backend never
   sends `approve: true` without a user selection. No auto-approval, no default-yes.

## Privacy mode

When `privacyMode` is enabled:

- No data leaves the device. No fetch calls to `/api/phrases` or `/api/transcribe`.
- The phrase model falls back to local char + word models only.
- Nothing is persisted to any server log or analytics endpoint.

Privacy mode is the enforced behavior if the network is unreachable. It is also a user-selectable
toggle in the caregiver settings.

## ACP permission safety (Possession only)

The ACP bridge in `apps/possession/backend/` must:

- Surface every `session/request_permission` event as a board choice before responding.
- Never call the ACP `approve` method without an explicit user selection.
- Never queue or batch permission approvals.
- Surface the exact resource or action being approved in plain English on the board.

## Medical copy rule

No copy in any app says "medical device", "clinical tool", "diagnose", "treat", or makes outcome
claims. Write "communication aid". Claims about speed or efficiency must cite the benchmark or a
published study.
