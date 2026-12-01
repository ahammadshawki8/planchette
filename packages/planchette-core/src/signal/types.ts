// packages/planchette-core/src/signal/types.ts

export type SignalSource = 'keyboard' | 'blink' | 'brow' | 'cheek' | 'sound';

export interface SignalSample {
  score: number; // 0 to 1 inclusive
  timestampMs: number; // from performance.now()
  source: SignalSource;
}

export type IntentKind = 'SELECT' | 'UNDO';

export interface IntentEvent {
  kind: IntentKind;
  timestampMs: number;
  holdDurationMs: number;
  recalibrationNeeded?: boolean;
}

export interface SignalAdapter {
  readonly source: SignalSource;
  start(): Promise<void>;
  stop(): void;
  onSample(handler: (sample: SignalSample) => void): void;
  onError(handler: (error: Error) => void): void;
}

export interface ProcessorConfig {
  threshold: number; // 0 to 1; default from calibration or 0.5
  minHoldMs: number; // default 300
  longHoldMs: number; // default 1000
  refractoryMs: number; // default 600
}

export interface ProcessorState {
  holdStartMs: number | null;
  refractoryUntilMs: number;
  undoFired: boolean;
  falsePositiveWindow: boolean[];
  recalibrationNeeded: boolean;
}

export interface CalibrationConfig {
  baselineDurationMs: number; // default 2000
  blinkCount: number; // default 3
}

export interface CalibrationResult {
  threshold: number;
  baselineMean: number;
  baselineStdDev: number;
  closedEyeMean: number;
  confidence: number; // 0 to 1; Fisher discriminant ratio clamped
}

export type CalibrationPhase = 'idle' | 'baseline' | 'blinks' | 'done' | 'error';

export interface CalibrationState {
  phase: CalibrationPhase;
  blinkPeaksCollected: number;
  result: CalibrationResult | null;
}
