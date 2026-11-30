export const VERSION = '0.0.0';

export { clamp } from './util/clamp.js';

export { partition, transition, TimerDriver } from './chooser/index.js';

export type {
  Candidate,
  CandidateGroup,
  CandidateKind,
  ChooserConfig,
  ChooserEvent,
  ChooserEventKind,
  ChooserOutput,
  ChooserPhase,
  ChooserSnapshot,
  ChooserState,
} from './chooser/index.js';
