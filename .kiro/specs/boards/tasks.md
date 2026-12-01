# Board System: Tasks

Each task is atomic and independently testable.

---

## Task 1: Type definitions

**Files:**

- `apps/seance/src/boards/types.ts`

**What to build:**

```ts
export interface Slot {
  candidateId: string;
  label: string;
  kind: 'char' | 'control' | 'word' | 'phrase';
  position: { x: number; y: number };
  group?: string;
}

export interface BoardDefinition {
  id: string;
  title: string;
  description: string;
  slots: Slot[];
  compose: (selections: string[]) => string;
  defaultScores?: Record<string, number>;
}
```

**Tests:** type-check passes.

---

## Task 2: Registry and spirit board stub

**Files:**

- `apps/seance/src/boards/spirit.ts`
- `apps/seance/src/boards/index.ts`

**What to build:**

`spirit.ts`: a `BoardDefinition` with id `"spirit"`, title `"Spirit Board"`, description `"Letter-by-letter scanning with AI prediction"`, empty slots array (not used), and a no-op compose function.

`index.ts`:

```ts
import type { BoardDefinition } from './types.js';
import { spiritBoard } from './spirit.js';

export const boards: Record<string, BoardDefinition> = {
  spirit: spiritBoard,
};

export function getBoard(id: string): BoardDefinition {
  return boards[id] ?? boards.spirit;
}
```

**Tests:**

- `apps/seance/tests/boards/registry.test.ts`:
  - `getBoard("spirit").id === "spirit"`
  - `getBoard("unknown").id === "spirit"` (fallback)

---

## Task 3: Engine state and setBoard

**Files:**

- `apps/seance/src/engine/types.ts` (add `activeBoard: string`, `boardSelections: string[]`)
- `apps/seance/src/engine/SeanceEngine.ts` (add `setBoard()`)

**What to build:**

Add to `EngineState`:

```ts
activeBoard: string; // default "spirit"
boardSelections: string[]; // default []
```

Add to `SeanceEngine`:

```ts
setBoard(id: string): void {
  const board = getBoard(id);
  this.updateState((s) => ({
    ...s,
    activeBoard: board.id,
    boardSelections: [],
  }));

  if (board.id !== 'spirit') {
    const candidates = board.slots.map((slot) => ({
      id: slot.candidateId,
      label: slot.label,
      kind: slot.kind,
      score: board.defaultScores?.[slot.candidateId] ?? 1.0,
    }));
    const sum = candidates.reduce((acc, c) => acc + c.score, 0);
    const normalized = candidates.map((c) => ({ ...c, score: c.score / sum }));
    this.applyPrepared(normalized);
  } else {
    this.requestPrediction();
  }
}
```

Update `handleChosen()`: when `activeBoard !== "spirit"`:

- `control:SPEAK`: compose `board.compose(boardSelections)`, speak it, clear `boardSelections`
- `control:BACKSPACE`: pop last from `boardSelections`
- Otherwise: push candidate ID to `boardSelections`

**Tests:**

- `apps/seance/tests/boards/engine.test.ts`:
  - `setBoard("spirit")` keeps prediction on
  - `setBoard("custom")` replaces candidates with board slots

---

## Task 4: URL parameter and board switcher UI

**Files:**

- `apps/seance/src/App.tsx` (read `?board=<id>`)
- `apps/seance/src/brand/Header.tsx` (add switcher)
- `apps/seance/src/i18n/en.ts` (add strings)

**What to build:**

In `App.tsx`, after `engine.start()`:

```ts
const params = new URLSearchParams(window.location.search);
const boardId = params.get('board');
if (boardId) {
  engine.setBoard(boardId);
}
```

In `Header.tsx`, add a select to the left of the Tour button:

```tsx
<select
  value={activeBoard}
  onChange={(e) => onBoardChange(e.target.value)}
  data-switch-ignore
  aria-label="Switch board"
  className={styles.boardSwitcher}
>
  {Object.values(boards).map((b) => (
    <option key={b.id} value={b.id}>
      {b.title}
    </option>
  ))}
</select>
```

Style: `--color-border` outline, Atkinson font, 24px height, margin-right 16px.

**Tests:**

- `apps/seance/tests/boards/url.test.ts`:
  - Mocking `window.location.search = "?board=voodoo"` calls `setBoard("voodoo")`
- Component test: switcher renders all boards, calls `onBoardChange`

---

## Task 5: CustomBoard component

**Files:**

- `apps/seance/src/board/CustomBoard.tsx`
- `apps/seance/src/board/CustomBoard.module.css`
- `apps/seance/src/board/Board.tsx` (conditional rendering)

**What to build:**

`CustomBoard.tsx`:

```tsx
import { useRef, useEffect } from 'react';
import { useSeance } from '../engine/context.js';
import { Planchette } from './Planchette.js';
import type { BoardDefinition } from '../boards/types.js';
import type { SlotRegistry } from './Board.js';
import styles from './CustomBoard.module.css';

export function CustomBoard({
  board,
  onSelectSlot,
}: {
  board: BoardDefinition;
  onSelectSlot: (id: string) => void;
}): JSX.Element {
  const highlightedGroupIndex = useSeance((s) => s.chooser.highlightedGroupIndex);
  const groups = useSeance((s) => s.chooser.groups);

  const boardRef = useRef<HTMLDivElement>(null);
  const slotElements = useRef<Map<string, HTMLElement>>(new Map());

  const highlightedGroup = groups[highlightedGroupIndex];
  const highlightedIds = new Set(highlightedGroup?.candidates.map((c) => c.id) ?? []);

  const registry: SlotRegistry = {
    register: (id, element) => slotElements.current.set(id, element),
    unregister: (id) => slotElements.current.delete(id),
    getPosition: (id) => {
      const boardElem = boardRef.current;
      const slotElem = slotElements.current.get(id);
      if (!boardElem || !slotElem) return null;
      const boardRect = boardElem.getBoundingClientRect();
      const slotRect = slotElem.getBoundingClientRect();
      return {
        x: slotRect.left + slotRect.width / 2 - boardRect.left,
        y: slotRect.top + slotRect.height / 2 - boardRect.top,
      };
    },
  };

  return (
    <div ref={boardRef} className={styles.customBoard}>
      {board.slots.map((slot) => {
        const focused = highlightedIds.has(slot.candidateId);
        return (
          <button
            key={slot.candidateId}
            type="button"
            ref={(el) => {
              if (el) registry.register(slot.candidateId, el);
              else registry.unregister(slot.candidateId);
            }}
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
        slotMap={new Map(board.slots.map((s, i) => [s.candidateId, `custom:${i}`]))}
        registry={registry}
      />
    </div>
  );
}
```

`CustomBoard.module.css`:

```css
.customBoard {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 1;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.slot {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 0.5rem 1rem;
  font-family: Outfit, sans-serif;
  font-weight: 600;
  font-size: clamp(1rem, 2.5vw, 1.5rem);
  color: var(--color-text);
  background: none;
  border: none;
  cursor: pointer;
  opacity: 0.55;
  transition:
    opacity 120ms ease-out,
    text-shadow 120ms ease-out;
}

.slot[data-focus='in'] {
  opacity: 1;
  color: var(--color-ember);
  text-shadow: var(--glow-ember);
}

@media (prefers-reduced-motion: reduce) {
  .slot {
    transition: none;
  }
}
```

In `Board.tsx`, conditionally render:

```tsx
const activeBoard = useSeance((s) => s.activeBoard);
const board = getBoard(activeBoard);

if (board.id !== 'spirit') {
  return <CustomBoard board={board} onSelectSlot={onSelectSlot} />;
}
// existing spirit board rendering
```

**Tests:**

- `apps/seance/tests/boards/CustomBoard.test.tsx`:
  - Renders all slots at their positions
  - Focused slot has `data-focus="in"` and ember glow
  - Click calls `onSelectSlot`

---

## Task 6: Tests

**Files:**

- `apps/seance/tests/boards/registry.test.ts`
- `apps/seance/tests/boards/compose.test.ts`
- `apps/seance/tests/boards/properties.test.ts`
- `apps/seance/tests/boards/engine.test.ts`
- `apps/seance/tests/boards/url.test.ts`
- `apps/seance/tests/boards/CustomBoard.test.tsx`

**What to build:**

Unit, property and component tests as outlined in design.md. Use `fast-check` for properties, `vitest` and `@testing-library/react` for components.

**Tests:** all pass, coverage on board system modules above 90%.

---

## Verification checklist

- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes
- [ ] `npm run test --workspace @planchette/seance` passes
- [ ] `npm run build --workspace @planchette/seance` succeeds
- [ ] Spirit board still works (no regression)
- [ ] URL parameter `?board=spirit` loads the spirit board
- [ ] Board switcher shows in the header and changes the active board
