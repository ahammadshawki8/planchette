import {
  transition,
  type Candidate,
  type ChooserConfig,
  type ChooserState,
  type Predictor,
} from '@planchette/core';
import { prepareCandidates } from '../../../apps/seance/src/engine/candidates.js';
import { applyCandidate, undoCompose } from '../../../apps/seance/src/engine/compose.js';
import { seedRandom } from '../util/prng.js';
import type { ComposeState } from '../../../apps/seance/src/engine/types.js';

export interface SimulationResult {
  target: string;
  typed: string;
  /** Switch activations (SELECTs). */
  activations: number;
  /** Dwell ticks the user waited through. */
  scanSteps: number;
  /** Simulated time: every tick at the chooser's current dwell plus a hold per activation. */
  timeMs: number;
  /** Characters of the target (for per-character metrics). */
  chars: number;
  /** Candidates the user selected that were words or phrases. */
  wordOrPhraseSelections: number;
  /** UNDO long holds the user needed to recover from noise. */
  undos: number;
  completed: boolean;
}

export const HOLD_MS = 400;
/** A long hold (UNDO) lasts past the SignalProcessor's 1000 ms long-hold threshold. */
export const UNDO_HOLD_MS = 1100;

/** Switch noise (B4): accidental and missed activations, reproducible with a seed. */
export interface NoiseModel {
  /** Chance per scan step that the switch fires by accident. */
  falseRate: number;
  /** Chance that an intended press does not register. */
  missRate: number;
  seed: number;
}
const MAX_TICKS = 20_000;

const EMPTY_STATE: ChooserState = {
  phase: 'scanning',
  groups: [],
  highlightedGroupIndex: 0,
  dwellMs: 1200,
  missedCycles: 0,
  history: [],
  chosen: null,
};

/** Lowercase a to z and single spaces, the alphabet the board can type. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z ]+/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/^ /, '');
}

const FILLER = new Set(
  'please thanks thank you i im am a an the would like just be great id d ll will some very really so it is s me my that'.split(
    ' ',
  ),
);
const NEGATION = new Set(['no', 'not', 'dont', 'don', 't', 'never']);

function contentWords(text: string): Set<string> {
  return new Set(
    normalizeText(text)
      .split(' ')
      .filter((w) => w !== '' && !FILLER.has(w)),
  );
}

/**
 * True when a phrase says what the target means: it holds every content word of the target, adds
 * at most three, and adds no negation the target lacks ("Water, thanks." answers "water please").
 */
export function sameIntent(phrase: string, target: string): boolean {
  const want = contentWords(target);
  const got = contentWords(phrase);
  if (want.size === 0) return false;
  for (const w of want) if (!got.has(w)) return false;
  let extra = 0;
  for (const w of got) {
    if (want.has(w)) continue;
    if (NEGATION.has(w)) return false;
    extra++;
  }
  return extra <= 3;
}

/**
 * The best next candidate for a user who knows the target: a model phrase that matches the rest
 * of the target at a word boundary, else the next word card, else the next letter (SPACE between
 * words, BACK to repair). Returns null when the target is typed.
 */
export function nextTargetId(
  typed: string,
  target: string,
  candidates: ReadonlyMap<string, Candidate>,
  acceptIntent = false,
): string | null {
  const text = normalizeText(typed);
  if (text.trim() === target) return null;
  if (acceptIntent && text.trim() !== '' && sameIntent(text, target)) return null;
  if (acceptIntent && text === '') {
    // Answering a question: any card that says what the user means will do.
    for (const c of candidates.values()) {
      if (c.kind === 'phrase' && c.id.startsWith('phrase:') && sameIntent(c.label, target)) {
        return c.id;
      }
    }
  }
  if (!`${target} `.startsWith(text)) return 'control:BACKSPACE';

  const atBoundary = text === '' || text.endsWith(' ');
  const remaining = target.slice(text.length);
  if (atBoundary) {
    let best: Candidate | null = null;
    for (const c of candidates.values()) {
      if (c.kind !== 'phrase' || !c.id.startsWith('phrase:')) continue;
      const label = normalizeText(c.label).trim();
      const fits = label !== '' && (remaining === label || remaining.startsWith(`${label} `));
      if (fits && (best === null || label.length > normalizeText(best.label).length)) best = c;
    }
    if (best !== null) return best.id;
  }

  const parts = text.split(' ');
  const prefix = parts[parts.length - 1] ?? '';
  const nextWord = target.split(' ')[parts.length - 1];
  if (nextWord === undefined) return 'control:BACKSPACE';
  if (prefix === nextWord) return 'control:SPACE';
  const wordId = `word:${nextWord}`;
  if (candidates.has(wordId) && nextWord.length - prefix.length >= 2) return wordId;
  return `char:${nextWord.charAt(prefix.length)}`;
}

/**
 * Simulates a single-switch user typing a target through the real core chooser, with Seance's
 * real candidate preparation and composition rules. The user waits until the highlighted group
 * contains the best next item and then selects it; scanning descends until one candidate is chosen.
 */
export class SimulatedUser {
  constructor(
    private readonly predictor: Predictor,
    private readonly config: ChooserConfig,
  ) {}

  async typeTarget(
    rawTarget: string,
    partnerUtterance = '',
    acceptIntent = false,
    noise: NoiseModel | null = null,
  ): Promise<SimulationResult> {
    const target = normalizeText(rawTarget).trim();
    let compose: ComposeState = { text: '', undo: [] };
    let activations = 0;
    let scanSteps = 0;
    let timeMs = 0;
    let wordOrPhraseSelections = 0;

    const predict = async (): Promise<Candidate[]> => {
      const text = compose.text;
      const parts = text.split(' ');
      const prefix = parts[parts.length - 1] ?? '';
      const raw = await this.predictor.predict({
        prefix,
        // The core contract: the text before the current word.
        sentenceSoFar: text.slice(0, text.length - prefix.length),
        partnerUtterance,
        hourOfDay: 12,
        privacy: false,
      });
      return prepareCandidates(raw, []);
    };

    let prepared = await predict();
    let byId = new Map(prepared.map((c) => [c.id, c]));
    let state = transition(EMPTY_STATE, { kind: 'RESET', candidates: prepared }, this.config).state;

    const rng = seedRandom(noise?.seed ?? 1);
    let undos = 0;

    while (scanSteps < MAX_TICKS) {
      const targetId = nextTargetId(compose.text, target, byId, acceptIntent);
      if (targetId === null) break;

      if (state.phase === 'undo_window') {
        // The undo window passes (one dwell), then the new distribution is shown.
        scanSteps++;
        timeMs += state.dwellMs;
        state = transition(state, { kind: 'DWELL_TICK' }, this.config).state;
        state = transition(state, { kind: 'CANDIDATES', candidates: prepared }, this.config).state;
        continue;
      }

      const group = state.groups[state.highlightedGroupIndex];
      const inGroup = group?.candidates.some((c) => c.id === targetId) ?? false;
      if (!inGroup) {
        scanSteps++;
        timeMs += state.dwellMs;
        if (noise !== null && rng() < noise.falseRate) {
          // An accidental activation selects the wrong group; the user undoes it with a long hold.
          const wrong = transition(
            state,
            { kind: 'SELECT', confirmedIntentional: false },
            this.config,
          );
          state = wrong.state;
          activations++;
          undos++;
          timeMs += UNDO_HOLD_MS;
          if (wrong.kind === 'CHOSEN') {
            state = transition(state, { kind: 'UNDO' }, this.config).state;
            compose = undoCompose(compose);
            prepared = await predict();
            byId = new Map(prepared.map((c) => [c.id, c]));
            state = transition(
              state,
              { kind: 'CANDIDATES', candidates: prepared },
              this.config,
            ).state;
          } else {
            state = transition(state, { kind: 'UNDO' }, this.config).state;
          }
          continue;
        }
        state = transition(state, { kind: 'DWELL_TICK' }, this.config).state;
        continue;
      }

      activations++;
      timeMs += HOLD_MS;
      if (noise !== null && rng() < noise.missRate) {
        // The press did not register: the highlight moves on and the user waits for it again.
        scanSteps++;
        timeMs += state.dwellMs;
        state = transition(state, { kind: 'DWELL_TICK' }, this.config).state;
        continue;
      }
      const out = transition(state, { kind: 'SELECT', confirmedIntentional: true }, this.config);
      state = out.state;
      if (out.kind === 'CHOSEN') {
        if (out.candidate.kind === 'word' || out.candidate.kind === 'phrase') {
          wordOrPhraseSelections++;
        }
        compose = applyCandidate(compose, out.candidate);
        prepared = await predict();
        byId = new Map(prepared.map((c) => [c.id, c]));
      }
    }

    const typed = normalizeText(compose.text).trim();
    const done = typed === target || (acceptIntent && typed !== '' && sameIntent(typed, target));
    return {
      target,
      typed,
      activations,
      scanSteps,
      timeMs,
      chars: target.length,
      wordOrPhraseSelections,
      undos,
      completed: done,
    };
  }
}
