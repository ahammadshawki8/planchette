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

export {
  SignalProcessor,
  Calibration,
  KeyboardAdapter,
  BlinkAdapter,
  faceGeometry,
} from './signal/index.js';

export type {
  SignalSource,
  SignalSample,
  FrameBox,
  FaceGeometry,
  IntentKind,
  IntentEvent,
  SignalAdapter,
  ProcessorConfig,
  ProcessorState,
  CalibrationConfig,
  CalibrationResult,
  CalibrationPhase,
  CalibrationState,
} from './signal/index.js';

export {
  NgramModel,
  trainNgramModel,
  WordModel,
  buildTrieFromCorpus,
  PersonalCache,
  NullPhraseProvider,
  MixturePredictor,
} from './predictor/index.js';

export type {
  PredictorContext,
  NgramModelData,
  TrieNode,
  PersonalCacheEntry,
  PersonalCacheData,
  MixtureWeights,
  Predictor,
  PhraseProvider,
} from './predictor/index.js';
