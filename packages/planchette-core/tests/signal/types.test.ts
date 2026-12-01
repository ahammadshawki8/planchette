// packages/planchette-core/tests/signal/types.test.ts
//
// Compile-only smoke test: importing every exported type causes a type error at
// build time if any export is missing or mis-typed. No runtime assertions needed.

import { describe, it } from 'vitest';
import type {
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
} from '../../src/signal/types.js';

describe('signal types (compile-only)', () => {
  it('exports every type required by TASK-SIG-1', () => {
    // These assignments are only here to anchor the imports so TypeScript checks them.
    const _source: SignalSource = 'keyboard';
    const _sample: SignalSample = { score: 0.5, timestampMs: 0, source: 'blink' };
    const _kind: IntentKind = 'SELECT';
    const _event: IntentEvent = { kind: 'SELECT', timestampMs: 0, holdDurationMs: 300 };
    const _config: ProcessorConfig = {
      threshold: 0.5,
      minHoldMs: 300,
      longHoldMs: 1000,
      refractoryMs: 600,
    };
    const _state: ProcessorState = {
      holdStartMs: null,
      refractoryUntilMs: 0,
      undoFired: false,
      falsePositiveWindow: [],
      recalibrationNeeded: false,
    };
    const _calConfig: CalibrationConfig = { baselineDurationMs: 2000, blinkCount: 3 };
    const _calResult: CalibrationResult = {
      threshold: 0.5,
      baselineMean: 0.1,
      baselineStdDev: 0.05,
      closedEyeMean: 0.9,
      confidence: 0.8,
    };
    const _phase: CalibrationPhase = 'baseline';
    const _calState: CalibrationState = {
      phase: 'blinks',
      blinkPeaksCollected: 1,
      result: null,
    };

    // SignalAdapter is an interface; verify it structurally via an inline object.
    const _adapter: SignalAdapter = {
      source: 'keyboard',
      start() {
        return Promise.resolve();
      },
      stop() {},
      onSample(_h) {},
      onError(_h) {},
    };

    // Silence unused-variable warnings while keeping the type checks.
    void _source;
    void _sample;
    void _kind;
    void _event;
    void _config;
    void _state;
    void _calConfig;
    void _calResult;
    void _phase;
    void _calState;
    void _adapter;
  });
});
