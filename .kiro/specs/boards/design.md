# Board System: Design

Requirement references are to boards/requirements.md.

---

## Architecture

```
BoardDefinition (data)
  |
  v
SeanceEngine.setBoard(id) --> replaces candidates --> chooser scans them
  |
  v
CustomBoard.tsx renders slots at positions
```

The spirit board is special: it uses prediction and the existing letter arc rendering. All other boards are "custom": their candidate distribution comes from the board definition, prediction is disabled, and they render via `CustomBoard.tsx`.

---

## Types (REQ-B-1)

```ts
// apps/seance/src/boards/types.ts
export interface Slot {
  candidateId: string; // e.g. "body:head", "level:5", "kind:sharp"
  label: string; // displayed text or glyph
  kind: 'char' | 'control' | 'word' | 'phrase';
  position: { x: number; y: number }; // percent of board box, 0..100
  group?: string; // optional grouping hint for multi-step boards
}

export interface BoardDefinition {
  id: string; // URL-safe unique ID
  title: string; // UI display name
  description: string; // short purpose
  slots: Slot[];
  compose: (selections: string[]) => string; // selections are candidate IDs in order
  defaultScores?: Record<string, number>; // optional score overrides (defaults to equal)
}
```

---

## Registry (REQ-B-2)

`apps/seance/src/boards/index.ts`:

```ts
import type { BoardDefinition } from './types.js';
import { spiritBoard } from './spirit.ts';
// import { voodooBoard } from './voodoo.ts'; // added when board-smith generates it

export const boards: Record<string, BoardDefinition> = {
  spirit: spiritBoard,
  // voodoo: voodooBoard,
};

export function getBoard(id: string): BoardDefinition {
  return boards[id] ?? boards.spirit;
}
```

---

## Spirit board as a BoardDefinition

`apps/seance/src/boards/spirit.ts`:

The spirit board is the existing letter board. Its definition is synthetic:

- `slots`: the 26 letters, SPACE, BACKSPACE, SPEAK, YES, NO, and quick phrases (candidate IDs match the existing format: `char:a`, `control:SPACE`, etc.)
- `compose`: not used (the existing compose logic stays in place)
- `defaultScores`: none (prediction drives all scores)

The engine treats `board === "spirit"` as a special case: prediction stays on, and candidates come from `prepareCandidates()` as before. The spirit board definition exists only for consistency in the registry.

---

## Engine integration (REQ-B-3)

Add to `EngineState`:

```ts
export interface EngineState {
  // existing fields...
  activeBoard: string; // default "spirit"
  boardSelections: string[]; // accumulated candidate IDs, cleared on speak
}
```

Add to `SeanceEngine`:

```ts
setBoard(id: string): void {
  const board = getBoard(id);
  this.updateState((s) => ({
    ...s,
    activeBoard: board.id,
    boardSelections: [],
    compose: { text: '', undo: [] },
  }));

  if (board.id === 'spirit') {
    // Restore prediction
    this.requestPrediction();
  } else {
    // Build candidates from board slots with equal or default scores
    const candidates = board.slots.map((slot) => ({
      id: slot.candidateId,
      label: slot.label,
      kind: slot.kind,
      score: board.defaultScores?.[slot.candidateId] ?? 1.0,
    }));
    // Normalize
    const sum = candidates.reduce((acc, c) => acc + c.score, 0);
    const normalized = candidates.map((c) => ({ ...c, score: c.score / sum }));
    this.applyPrepared(normalized);
  }
}
```

When a candidate is chosen on a non-spirit board:

- If `control:SPEAK`: call `board.compose(boardSelections)`, speak it, clear `boardSelections`
- If `control:BACKSPACE`: pop the last selection from `boardSelections`
- Otherwise: push the candidate ID to `boardSelections`, announce the label

The compose bar shows the accumulated labels (not IDs) separated by commas when not on the spirit board.

---

## URL parameter and UI switcher (REQ-B-4)

In `App.tsx`, read `?board=<id>` after the engine starts and call `engine.setBoard(id)`.

In `Header.tsx`, add a small select (or a button that opens a menu):

```tsx
<select
  value={activeBoard}
  onChange={(e) => onBoardChange(e.target.value)}
  data-switch-ignore
  aria-label={t('boardSwitcher')}
>
  <option value="spirit">{t('boardSpirit')}</option>
  <option value="voodoo">{t('boardVoodoo')}</option>
</select>
```

Style: minimal, `--color-border` outline, Atkinson font, sits to the left of the Tour button.

---

## CustomBoard rendering (REQ-B-5)

`apps/seance/src/board/CustomBoard.tsx`:

```tsx
export function CustomBoard({
  board,
  highlightedIds,
  onSelectSlot,
}: {
  board: BoardDefinition;
  highlightedIds: Set<string>;
  onSelectSlot: (id: string) => void;
}): JSX.Element {
  return (
    <div className={styles.customBoard}>
      {board.slots.map((slot) => {
        const focused = highlightedIds.has(slot.candidateId);
        return (
          <button
            key={slot.candidateId}
            type="button"
            className={styles.slot}
            data-focus={focused ? 'in' : 'out'}
            style={{
              left: `${slot.position.x}%`,
              top: `${slot.position.y}%`,
            }}
            onClick={() => onSelectSlot(slot.candidateId)}
          >
            {slot.label}
          </button>
        );
      })}
      <Planchette
        candidates={board.slots.map((s) => ({
          id: s.candidateId,
          label: s.label,
          kind: s.kind,
          score: 1,
        }))}
        groups={groups}
        highlightedGroupIndex={highlightedGroupIndex}
        slotMap={slotMapFromBoard(board)}
        registry={registry}
      />
    </div>
  );
}
```

Styling: same tokens as the letter board, `--glow-ember` on focus, Outfit 600 for labels.

---

## Tests (REQ-B-7)

### Unit tests

`apps/seance/tests/boards/registry.test.ts`:

- `getBoard("spirit")` returns the spirit definition
- `getBoard("unknown")` falls back to spirit
- Each registered board has unique slot IDs

`apps/seance/tests/boards/compose.test.ts`:

- For each board, `compose(selections)` produces the expected sentence

### Property tests

`apps/seance/tests/boards/properties.test.ts`:

- For any board definition, all slot positions are in 0..100
- For any board definition, candidate IDs are unique
- For any board definition, `compose([])` does not throw

### Integration tests

`apps/seance/tests/boards/switching.test.ts`:

- Switching boards via `setBoard()` replaces candidates
- URL parameter `?board=voodoo` loads the voodoo board
- Switching back to spirit restores prediction

### E2E test

`apps/seance/e2e/custom-board.e2e.ts`:

- Navigate to `/?board=voodoo`
- Select a body region, a pain level, a kind
- Confirm SPEAK
- Verify the banner shows the composed sentence

---

## Migration path

1. Create `types.ts`, `index.ts`, `spirit.ts` stubs
2. Add `activeBoard` and `boardSelections` to `EngineState`
3. Implement `setBoard()` in `SeanceEngine`
4. Add URL parameter and board switcher UI
5. Implement `CustomBoard.tsx`
6. Write tests
7. The board-smith agent generates `voodoo.ts` from `.kiro/boards/voodoo.md` (next task)

---

## Correctness properties

- **P-BOARD-1:** For any board, all slot candidate IDs are unique
- **P-BOARD-2:** For any board, all slot positions are within 0..100
- **P-BOARD-3:** For any sequence of selections, `compose(selections)` returns a string (does not throw)
