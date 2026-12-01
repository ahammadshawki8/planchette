// packages/planchette-core/src/signal/index.ts

export { SignalProcessor } from './SignalProcessor.js';
export { Calibration } from './Calibration.js';
export { KeyboardAdapter } from './adapters/KeyboardAdapter.js';
export { BlinkAdapter } from './adapters/BlinkAdapter.js';

export type {
  SignalSource,
  SignalSample,
  IntentKind,
  IntentEvent,
  SignalAdapter,
  ProcessorConfig,
  ProcessorState,
  CalibrationConfig,
  CalibrationResult,
  CalibrationPhase,
  CalibrationState,
} from './types.js';
