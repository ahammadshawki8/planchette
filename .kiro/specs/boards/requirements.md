# Board System: Requirements

## Overview

The Seance board system supports multiple scanning boards in a single app. The spirit board (letter board) is the default and always available. Additional boards can define custom candidate distributions and compose rules, allowing domain-specific layouts (pain map, yes/no trees, picture grids, quick choice sets) without changing the engine or chooser.

A board specification is a data structure that defines candidates, their visual positions, and how selections compose into spoken text. The board-smith agent generates these from one-page markdown specs.

## Requirements

### REQ-B-1: BoardDefinition type

A `BoardDefinition` interface in `apps/seance/src/boards/types.ts` with:

- `id: string` (unique, URL-safe, e.g. `"voodoo"`, `"spirit"`)
- `title: string` (displayed in UI, e.g. `"Pain Map"`)
- `description: string` (short purpose statement)
- `slots: Slot[]` where each slot has:
  - `candidateId: string` (e.g. `"body:head"`, `"level:5"`)
  - `label: string` (displayed glyph or text)
  - `kind: 'char' | 'control' | 'word' | 'phrase'`
  - `position: { x: number; y: number }` (percent of board box, 0..100)
  - `group?: string` (optional grouping for multi-step selection)
- `compose: (selections: string[]) => string` (turns a sequence of candidate IDs into the sentence to speak)
- `defaultScores?: Record<string, number>` (optional score overrides)

### REQ-B-2: Board registry

A module `apps/seance/src/boards/index.ts` that:

- Exports `const boards: Record<string, BoardDefinition>`
- Includes `"spirit"` (the existing letter board, converted to a BoardDefinition)
- Exports `function getBoard(id: string): BoardDefinition` (falls back to spirit if not found)

### REQ-B-3: Engine board switching

`SeanceEngine` supports an active board:

- `setBoard(id: string): void` loads the board definition and replaces the prepared distribution with the board's slots (prediction stays off for non-spirit boards)
- Selections are collected; when SPEAK is confirmed, `compose(selections)` produces the sentence
- BACKSPACE removes the last selection (not the last character)
- Switching back to `"spirit"` restores prediction-driven candidates

### REQ-B-4: Board switcher UI

A select or button in `apps/seance/src/brand/Header.tsx` (data-switch-ignore, accessible label) that calls `engine.setBoard(id)`. The URL parameter `?board=<id>` overrides the initial board.

### REQ-B-5: Custom board rendering

A new component `apps/seance/src/board/CustomBoard.tsx` renders non-spirit boards:

- Uses the same design tokens, focus glow, and planchette pointer as the letter board
- Slots positioned at their defined percent coordinates
- Grouped slots (if `group` is defined) render with a subtle visual connection (e.g., a labeled region)

### REQ-B-6: Contrast and safety

Custom boards respect:

- 4.5:1 minimum contrast for all text
- No flashing or rapid motion
- Calm mode overrides (high contrast, no ornament)
- Reduced motion preference

### REQ-B-7: Tests

- Unit: `compose()` produces expected sentences for each board
- Unit: slot rendering and positioning
- Property: every slot has a unique ID and valid position (0..100)
- Integration: switching boards via URL parameter and UI
- E2E: select slots on a custom board, confirm, verify spoken output

## Out of scope (this tier)

- Dynamic board generation in the browser
- Board editor UI
- Saving user-created boards to localStorage
- Multi-language boards (wait for Bangla tier)

## Acceptance criteria

1. `apps/seance/src/boards/types.ts` exists with `BoardDefinition` and `Slot` types
2. `apps/seance/src/boards/index.ts` exports `boards` and `getBoard()`
3. The spirit board is registered as `"spirit"` with its current behavior
4. `SeanceEngine.setBoard()` switches the active board and replaces candidates
5. `CustomBoard.tsx` renders slots at their positions with focus states
6. The board switcher in the header works and respects `?board=<id>`
7. All tests pass: `npm run test --workspace @planchette/seance`
8. `npm run check` passes (typecheck, lint, build)
