import type {
  Candidate,
  CandidateGroup,
  ChooserConfig,
  ChooserEvent,
  ChooserOutput,
  ChooserSnapshot,
  ChooserState,
} from './types.js';
import { partition } from './partition.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Applies adaptive dwell decay or boost.
 *
 * confirmedIntentional === true  -> nudge down by dwellDecayMs
 * confirmedIntentional === false -> nudge up by missedCycleBoostMs
 * confirmedIntentional undefined -> no change
 */
function applyDecay(
  dwellMs: number,
  confirmedIntentional: boolean | undefined,
  config: ChooserConfig,
): number {
  if (confirmedIntentional === true) {
    return Math.max(dwellMs - config.dwellDecayMs, config.minDwellMs);
  }
  if (confirmedIntentional === false) {
    return Math.min(dwellMs + config.missedCycleBoostMs, config.maxDwellMs);
  }
  return dwellMs;
}

/**
 * Applies control floor scores before partitioning.
 * Any candidate with kind === 'control' gets at least config.controlFloorScore.
 */
function applyControlFloors(candidates: Candidate[], config: ChooserConfig): Candidate[] {
  return candidates.map((c) =>
    c.kind === 'control' && c.score < config.controlFloorScore
      ? { ...c, score: config.controlFloorScore }
      : c,
  );
}

function pushSnapshot(history: ChooserSnapshot[], snap: ChooserSnapshot): ChooserSnapshot[] {
  return [...history, snap].slice(-10);
}

/** Drops the trailing descent snapshots of the selection in progress. */
function withoutDescents(history: ChooserSnapshot[]): ChooserSnapshot[] {
  let end = history.length;
  while (end > 0 && history[end - 1]?.descent === true) end--;
  return history.slice(0, end);
}

/**
 * The snapshot that undoing a choice returns to: the top level of the distribution the choice was
 * made from (the first descent of this selection), or the current groups if there was no descent.
 */
function choiceSnapshot(state: ChooserState): ChooserSnapshot {
  let i = state.history.length;
  while (i > 0 && state.history[i - 1]?.descent === true) i--;
  const top = state.history[i];
  return {
    groups: top?.descent === true ? top.groups : state.groups,
    dwellMs: state.dwellMs,
    chosen: state.chosen,
  };
}

/**
 * Handles a SELECT event when the highlighted group has exactly one candidate.
 * Returns a CHOSEN output (or transitions to confirming for SPEAK).
 */
function selectSingleCandidate(
  state: ChooserState,
  candidate: Candidate,
  config: ChooserConfig,
  event: ChooserEvent,
): ChooserOutput {
  if (candidate.kind === 'control' && candidate.label === 'SPEAK') {
    // SPEAK requires a second SELECT in confirming phase.
    return {
      kind: 'STATE_CHANGED',
      state: {
        ...state,
        phase: 'confirming',
        groups: [{ candidates: [candidate], mass: 1 }],
        highlightedGroupIndex: 0,
        missedCycles: 0,
      },
    };
  }

  const newHistory = pushSnapshot(withoutDescents(state.history), choiceSnapshot(state));
  const newDwell = applyDecay(state.dwellMs, event.confirmedIntentional, config);

  return {
    kind: 'CHOSEN',
    candidate,
    state: {
      ...state,
      phase: 'undo_window',
      history: newHistory,
      chosen: candidate,
      dwellMs: newDwell,
      highlightedGroupIndex: -1,
    },
  };
}

/**
 * Handles a SELECT event in scanning or descending phase.
 */
function handleSelect(
  state: ChooserState,
  event: ChooserEvent,
  config: ChooserConfig,
): ChooserOutput {
  const group: CandidateGroup | undefined = state.groups[state.highlightedGroupIndex];

  // Guard: if no group is highlighted, return unchanged state.
  if (group === undefined) {
    return { kind: 'STATE_CHANGED', state };
  }

  if (group.candidates.length === 1) {
    const candidate = group.candidates[0];
    if (candidate === undefined) {
      return { kind: 'STATE_CHANGED', state };
    }
    return selectSingleCandidate(state, candidate, config, event);
  }

  // Recurse: partition the group's candidates further.
  const subGroups = partition(group.candidates, config.k);
  return {
    kind: 'STATE_CHANGED',
    state: {
      ...state,
      phase: 'descending',
      history: pushSnapshot(state.history, {
        groups: state.groups,
        dwellMs: state.dwellMs,
        chosen: state.chosen,
        descent: true,
      }),
      groups: subGroups,
      highlightedGroupIndex: 0,
      missedCycles: 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Public transition function
// ---------------------------------------------------------------------------

/**
 * Pure state machine transition. No side effects, no I/O, no clocks.
 *
 * @param state  - Current chooser state.
 * @param event  - The event to process.
 * @param config - Chooser configuration.
 * @returns A ChooserOutput describing the next state (and optionally a chosen candidate).
 */
export function transition(
  state: ChooserState,
  event: ChooserEvent,
  config: ChooserConfig,
): ChooserOutput {
  switch (event.kind) {
    // -------------------------------------------------------------------------
    case 'DWELL_TICK': {
      if (state.phase === 'scanning' || state.phase === 'descending') {
        const next = (state.highlightedGroupIndex + 1) % state.groups.length;
        let { missedCycles, dwellMs } = state;
        if (next === 0) {
          missedCycles += 1;
          dwellMs = Math.min(dwellMs + config.missedCycleBoostMs, config.maxDwellMs);
        }
        return {
          kind: 'STATE_CHANGED',
          state: { ...state, highlightedGroupIndex: next, missedCycles, dwellMs },
        };
      }

      if (state.phase === 'undo_window') {
        // Undo window expired; return to scanning.
        return {
          kind: 'STATE_CHANGED',
          state: {
            ...state,
            phase: 'scanning',
            highlightedGroupIndex: 0,
            chosen: null,
          },
        };
      }

      // No-op in confirming or chosen.
      return { kind: 'STATE_CHANGED', state };
    }

    // -------------------------------------------------------------------------
    case 'SELECT': {
      if (state.phase === 'scanning' || state.phase === 'descending') {
        return handleSelect(state, event, config);
      }

      if (state.phase === 'confirming') {
        // The candidate must be SPEAK; this is the second SELECT that confirms it.
        const group = state.groups[0];
        const candidate = group?.candidates[0];
        if (candidate === undefined) {
          return { kind: 'STATE_CHANGED', state };
        }
        const newHistory = pushSnapshot(withoutDescents(state.history), choiceSnapshot(state));
        const newDwell = applyDecay(state.dwellMs, event.confirmedIntentional, config);
        return {
          kind: 'CHOSEN',
          candidate,
          state: {
            ...state,
            phase: 'undo_window',
            history: newHistory,
            chosen: candidate,
            dwellMs: newDwell,
            highlightedGroupIndex: -1,
          },
        };
      }

      if (state.phase === 'undo_window') {
        // SELECT during undo_window means the user chose NOT to undo; go to scanning.
        return {
          kind: 'STATE_CHANGED',
          state: {
            ...state,
            phase: 'scanning',
            highlightedGroupIndex: 0,
            chosen: null,
          },
        };
      }

      return { kind: 'STATE_CHANGED', state };
    }

    // -------------------------------------------------------------------------
    case 'UNDO': {
      if (state.history.length === 0) {
        return { kind: 'STATE_CHANGED', state };
      }
      const snap = state.history[state.history.length - 1];
      if (snap === undefined) {
        return { kind: 'STATE_CHANGED', state };
      }
      const rest = state.history.slice(0, -1);
      return {
        kind: 'STATE_CHANGED',
        state: {
          // Undoing a descent steps back up one level; undoing a choice returns to scanning.
          phase:
            snap.descent === true && rest[rest.length - 1]?.descent === true
              ? 'descending'
              : 'scanning',
          groups: snap.groups,
          highlightedGroupIndex: 0,
          dwellMs: snap.dwellMs,
          missedCycles: 0,
          history: rest,
          chosen: snap.chosen,
        },
      };
    }

    // -------------------------------------------------------------------------
    case 'CANDIDATES': {
      const incoming = event.candidates;
      if (incoming === undefined || incoming.length === 0) {
        // Empty distribution: return unchanged and let the caller log a warning.
        return { kind: 'STATE_CHANGED', state };
      }
      const withFloors = applyControlFloors(incoming, config);
      const newGroups = partition(withFloors, config.k);

      // If there was a chosen candidate when CANDIDATES arrives, snapshot it.
      // A new distribution ends any selection in progress: its descents are stale.
      let newHistory = withoutDescents(state.history);
      if (state.chosen !== null) {
        const snap: ChooserSnapshot = {
          groups: state.groups,
          dwellMs: state.dwellMs,
          chosen: state.chosen,
        };
        newHistory = pushSnapshot(newHistory, snap);
      }

      return {
        kind: 'STATE_CHANGED',
        state: {
          phase: 'scanning',
          groups: newGroups,
          highlightedGroupIndex: 0,
          dwellMs: state.dwellMs,
          missedCycles: 0,
          history: newHistory,
          chosen: null,
        },
      };
    }

    // -------------------------------------------------------------------------
    case 'RESET': {
      const incoming = event.candidates;
      if (incoming !== undefined && incoming.length > 0) {
        const withFloors = applyControlFloors(incoming, config);
        const newGroups = partition(withFloors, config.k);
        return {
          kind: 'STATE_CHANGED',
          state: {
            phase: 'scanning',
            groups: newGroups,
            highlightedGroupIndex: 0,
            dwellMs: config.dwellMs,
            missedCycles: 0,
            history: [],
            chosen: null,
          },
        };
      }
      // Reset with existing groups.
      return {
        kind: 'STATE_CHANGED',
        state: {
          ...state,
          phase: 'scanning',
          highlightedGroupIndex: 0,
          dwellMs: config.dwellMs,
          missedCycles: 0,
          history: [],
          chosen: null,
        },
      };
    }
  }
}
