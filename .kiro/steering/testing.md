---
inclusion: fileMatch
fileMatchPattern:
  - '**/*.test.ts'
  - '**/*.test.tsx'
  - 'packages/planchette-core/src/**'
---

# Testing conventions

## Framework

- Unit and property tests: Vitest 5 + fast-check 4.
- E2E: Playwright.
- Accessibility: axe-core (called inside Playwright tests).
- React component tests: `@testing-library/react` 16.

Test files live in the `tests/` subdirectory of each workspace. File names: `*.test.ts` or
`*.test.tsx`. Do not co-locate test files with source files in `planchette-core`.

## Coverage target

`packages/planchette-core` must reach 90% line and branch coverage. Run `vitest run --coverage`
to verify. CI fails below 90%.

## Property-based tests (fast-check)

Property tests are required for every invariant listed in the core specs (design.md) and below. Use
`fc.assert(fc.property(...))`. Give each property test a descriptive label string.

### Chooser invariants (all must have property tests)

1. **Every candidate is reachable.** For any distribution of candidates, every item appears in
   some group at every recursion level. Arbitraries: list of (label, probability) pairs that sum
   to 1; k in [2, 4].
2. **Expected scan steps are never worse than linear.** The expected number of group visits to
   reach a randomly chosen item is <= n (the number of candidates).
3. **UNDO restores the previous state.** After any sequence of SELECT actions, calling UNDO once
   returns the chooser state to exactly what it was before the last SELECT.
4. **Group masses sum to 1.** For any partition, `sum(group.mass) === 1.0` within floating-point
   tolerance (use `Math.abs(sum - 1) < 1e-9`).
5. **No empty groups.** No partition produced by the chooser contains a group with zero candidates.
6. **Partition is deterministic.** The same distribution and k always produce the same partition.

### Predictor invariants

7. **N-gram probabilities sum to 1.** For any prefix, the sum of next-character probabilities
   equals 1.0 within tolerance.
8. **Grapheme segmentation round-trips.** For any string s, joining the grapheme clusters from
   `Intl.Segmenter` equals s.

### Signal processor invariants

9. **No SELECT for holds under minHoldMs.** For any sequence of samples shorter than the
   calibrated `minHoldMs`, the processor never emits a SELECT event.

## Naming conventions

- Unit tests: `describe('ComponentName / functionName', () => { it('does X when Y', ...) })`.
- Property tests: `describe('Property: invariant name', () => { it('holds for ...', ...) })`.
- Use `fc.sample` in test descriptions to show failing input when a property fails.

## E2E tests (Playwright)

Required flows for Seance:

- Compose and speak "I need water" using keyboard-switch mode only (no camera).
- Partner-context ranking: mock the transcription response, verify the top phrase card contains
  an expected answer.
- Calm mode: enable it, verify no motion, verify contrast.

Required flows for Possession:

- Task picker: load a fixture `.kiro/specs/` tree, verify tasks appear as board options.
- Permission request: mock an ACP `request_permission` event, verify YES/NO appear, select YES,
  verify the backend sends the approve response.

## A11y tests

Each Playwright test must call `axe.run()` after each major state change. No serious or critical
violations allowed. Run with the axe rules for WCAG 2.2 AA enabled.

## Running tests

```
# All workspaces
npm run test

# Core only (save-triggered hook target)
npm run test --workspace @planchette/core

# With coverage
npm run test --workspace @planchette/core -- --coverage
```
