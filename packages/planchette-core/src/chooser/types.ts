// packages/planchette-core/src/chooser/types.ts

export type CandidateKind = 'char' | 'word' | 'phrase' | 'control';

export interface Candidate {
  /** Unique within one distribution; stable across re-ranks. */
  id: string;
  label: string;
  kind: CandidateKind;
  /** Non-negative; will be normalized by the chooser. */
  score: number;
}

export interface CandidateGroup {
  candidates: Candidate[];
  /** Sum of normalized scores in this group. */
  mass: number;
}

export type ChooserPhase = 'scanning' | 'descending' | 'confirming' | 'undo_window' | 'chosen';

export interface ChooserState {
  phase: ChooserPhase;
  /** Current level partition. */
  groups: CandidateGroup[];
  /** 0-based; -1 when not scanning. */
  highlightedGroupIndex: number;
  /** Current adaptive dwell interval in ms. */
  dwellMs: number;
  missedCycles: number;
  /** Stack for UNDO; max depth 10. */
  history: ChooserSnapshot[];
  /** Set when phase === 'chosen'. */
  chosen: Candidate | null;
}

/** Captures enough state to restore after UNDO. */
export interface ChooserSnapshot {
  groups: CandidateGroup[];
  dwellMs: number;
  chosen: Candidate | null;
  /** True for the level the user stepped down from while descending (UNDO steps back up). */
  descent?: boolean;
}

export type ChooserEventKind =
  | 'DWELL_TICK' // timer advanced; move to next group
  | 'SELECT' // user selected the highlighted group
  | 'UNDO' // user triggered undo intent
  | 'RESET' // hard reset to scanning with a new distribution
  | 'CANDIDATES'; // new candidate distribution provided

export interface ChooserEvent {
  kind: ChooserEventKind;
  /** Used with CANDIDATES event. */
  candidates?: Candidate[];
  /** Used with SELECT for adaptive dwell. */
  confirmedIntentional?: boolean;
}

export interface ChooserConfig {
  /** 2 to 4; default 2. */
  k: number;
  /** Default 1200. */
  dwellMs: number;
  /** Default 800. */
  minDwellMs: number;
  /** Default 2400. */
  maxDwellMs: number;
  /** Decrease after intentional select; default 50. */
  dwellDecayMs: number;
  /** Default 200. */
  missedCycleBoostMs: number;
  /** Floor probability for control candidates; default 0.05. */
  controlFloorScore: number;
  /** Passes through to UI; no effect on transitions. */
  reducedMotion: boolean;
}

export type ChooserOutput =
  | { kind: 'STATE_CHANGED'; state: ChooserState }
  | { kind: 'CHOSEN'; candidate: Candidate; state: ChooserState };
