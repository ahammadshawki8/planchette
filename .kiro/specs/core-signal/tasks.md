# core-signal: Tasks

Each task is independently buildable and testable. No task may leave `npm run check` failing.
Requirement references are to core-signal/requirements.md.

---

- [ ] **TASK-SIG-1: Define signal types**
      Create `packages/planchette-core/src/signal/types.ts` exporting `SignalSource`,
      `SignalSample`, `IntentKind`, `IntentEvent`, `SignalAdapter`, `ProcessorConfig`,
      `ProcessorState`, `CalibrationConfig`, `CalibrationResult`, `CalibrationPhase`, and
      `CalibrationState` exactly as specified in design.md.
      Write a trivial compile-only test that imports every exported type.
      Satisfies: REQ-1.3, REQ-1.5.

- [ ] **TASK-SIG-2: Implement SignalProcessor**
      Create `packages/planchette-core/src/signal/SignalProcessor.ts`.
      Export class `SignalProcessor` with constructor `(config: ProcessorConfig)`,
      method `processSample(sample: SignalSample, nowMs: number): IntentEvent | null`,
      method `reset(): void`,
      method `confirmSelection(intentional: boolean): void`.
      No dependency on `Date`, `performance`, `setTimeout`, or any DOM API.
      Satisfies: REQ-4.1, REQ-4.2, REQ-4.3, REQ-4.4, REQ-4.5, REQ-4.6, REQ-4.7.

- [ ] **TASK-SIG-3: Unit tests for SignalProcessor**
      Create `packages/planchette-core/tests/signal/SignalProcessor.test.ts`.
      Cover: SELECT fires on falling edge after minHoldMs; UNDO fires before falling edge at
      longHoldMs; natural blink (hold < minHoldMs) produces no event; refractory period blocks
      subsequent samples; reset clears state; confirmSelection sets recalibrationNeeded after
      10% false-positive rate.
      All tests use synthetic sample arrays; no timers, no camera.
      Satisfies: REQ-4.1, REQ-4.2, REQ-4.3, REQ-4.4, REQ-4.7, REQ-5.5.

- [ ] **TASK-SIG-4: Property-based tests for SignalProcessor**
      Create `packages/planchette-core/tests/signal/SignalProcessor.property.test.ts`.
      Implement fast-check arbitraries for sample streams and processor configs.
      Verify P-SIG-1 through P-SIG-6 as defined in design.md.
      Satisfies: REQ-4.1, REQ-4.2, REQ-4.3, REQ-4.4, REQ-4.6, REQ-6.3, REQ-6.4.

- [ ] **TASK-SIG-5: Implement Calibration**
      Create `packages/planchette-core/src/signal/Calibration.ts`.
      Export class `Calibration` with constructor `(config: CalibrationConfig)`,
      method `processSample(sample: SignalSample): CalibrationState`,
      method `getResult(): CalibrationResult | null`,
      method `serialize(): object`,
      static method `deserialize(data: object): CalibrationResult`.
      No DOM or async dependencies in the pure logic; `start()` and async loading belong to the
      adapter layer.
      Satisfies: REQ-5.1, REQ-5.2, REQ-5.3, REQ-5.4, REQ-5.6.

- [ ] **TASK-SIG-6: Unit tests for Calibration**
      Create `packages/planchette-core/tests/signal/Calibration.test.ts`.
      Cover: baseline statistics computed correctly from a synthetic sample stream; threshold set
      to midpoint; confidence proportional to separation; serialize/deserialize round-trip;
      insufficient blinks produces phase "error" and confidence 0.
      Satisfies: REQ-5.1, REQ-5.2, REQ-5.3, REQ-5.4, REQ-5.6.

- [ ] **TASK-SIG-7: Implement KeyboardAdapter**
      Create `packages/planchette-core/src/signal/adapters/KeyboardAdapter.ts`.
      Export class `KeyboardAdapter` implementing `SignalAdapter` with constructor
      `(config: { triggerKey: string })`.
      Synthesize samples at 60 Hz on keydown, emit a final score-0 sample on keyup.
      Remove listeners in `stop()`.
      Satisfies: REQ-1.1, REQ-1.2, REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.4, REQ-6.1.

- [ ] **TASK-SIG-8: Unit tests for KeyboardAdapter**
      Create `packages/planchette-core/tests/signal/KeyboardAdapter.test.ts`.
      Use a jsdom or fake-timers environment.
      Cover: samples emitted at ~60 Hz while key is held; score-0 sample on release; stop()
      removes listeners; non-trigger keys ignored; configurable trigger key.
      Satisfies: REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.4.

- [ ] **TASK-SIG-9: Implement BlinkAdapter (structure only, no MediaPipe in tests)**
      Create `packages/planchette-core/src/signal/adapters/BlinkAdapter.ts`.
      Export class `BlinkAdapter` implementing `SignalAdapter`.
      All MediaPipe and `getUserMedia` calls are inside this file only.
      `start()` is async and calls `onError` on permission failure or model load failure.
      Satisfies: REQ-1.4, REQ-3.1, REQ-3.2, REQ-3.3, REQ-3.4, REQ-3.5, REQ-6.2.

- [ ] **TASK-SIG-10: Integration smoke test for BlinkAdapter (mock MediaPipe)**
      Create `packages/planchette-core/tests/signal/BlinkAdapter.test.ts`.
      Mock `@mediapipe/tasks-vision` and `navigator.mediaDevices.getUserMedia`.
      Verify: score computed as mean of eyeBlinkLeft and eyeBlinkRight; score 0 when no face
      detected; onError called when getUserMedia rejects; stop() cancels the animation frame loop.
      Satisfies: REQ-3.2, REQ-3.3, REQ-3.5, REQ-6.2.

- [ ] **TASK-SIG-11: Export public API**
      Create `packages/planchette-core/src/signal/index.ts` re-exporting:
      `SignalProcessor`, `Calibration`, `KeyboardAdapter`, `BlinkAdapter`, and all types from
      `types.ts`.
      Verify that `import { SignalProcessor } from "@planchette/core"` resolves correctly after
      adding signal to the root `src/index.ts`.
      Satisfies: REQ-1.3.
