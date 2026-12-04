// packages/planchette-core/src/signal/types.ts

export type SignalSource = 'keyboard' | 'blink' | 'brow' | 'cheek' | 'sound';

/** A box in the camera frame, as fractions (0 to 1) of its width and height, not mirrored. */
export interface FrameBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the face and eyes are in the camera frame, for an on-screen tracking overlay. */
export interface FaceGeometry {
  face: FrameBox;
  /** The person's own left and right eye (on the right and left of the unmirrored frame). */
  leftEye: FrameBox;
  rightEye: FrameBox;
  /** How closed each eye is, 0 open to 1 closed. */
  leftClosed: number;
  rightClosed: number;
}

export interface SignalSample {
  score: number; // 0 to 1 inclusive
  timestampMs: number; // from performance.now()
  source: SignalSource;
  /** Camera input only: the tracked face, when one is in view. */
  face?: FaceGeometry;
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
