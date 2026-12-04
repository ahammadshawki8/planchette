# core-signal: Design

## Overview

The signal pipeline turns raw sensor data into discrete intent events (`SELECT`, `UNDO`).
It has three layers: adapters (source), processor (intent detection), and calibration (threshold
management). The processor is pure; adapters own all I/O.

---

## TypeScript Interfaces and Types

```typescript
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
```

---

## Module Layout

```
packages/planchette-core/src/signal/
  types.ts            -- all types above, no logic
  SignalProcessor.ts  -- pure processor class
  Calibration.ts      -- calibration state machine
  adapters/
    KeyboardAdapter.ts
    BlinkAdapter.ts   -- MediaPipe isolated here
  index.ts            -- re-exports public API
```

---

## Signal Processor: Algorithm

The processor receives one sample at a time via `processSample(sample, nowMs)` and returns an
`IntentEvent | null`. It holds no timers; callers supply the current time.

```
processSample(sample, nowMs):
  if nowMs < state.refractoryUntilMs:
    return null                          // in refractory period

  if sample.score >= config.threshold:
    if state.holdStartMs is null:
      state.holdStartMs = sample.timestampMs  // begin hold
    holdDuration = sample.timestampMs - state.holdStartMs

    if holdDuration >= config.longHoldMs and not state.undoFired:
      state.undoFired = true
      state.refractoryUntilMs = nowMs + config.refractoryMs
      return { kind: "UNDO", timestampMs: nowMs, holdDurationMs: holdDuration }

    return null  // SELECT fires on falling edge only

  else:
    // Falling edge
    if state.holdStartMs is not null:
      holdDuration = sample.timestampMs - state.holdStartMs
      wasHeld = holdDuration >= config.minHoldMs
      prev_undoFired = state.undoFired
      state.holdStartMs = null
      state.undoFired = false
      if wasHeld and not prev_undoFired:
        state.refractoryUntilMs = nowMs + config.refractoryMs
        return { kind: "SELECT", timestampMs: nowMs, holdDurationMs: holdDuration }
    return null
```

The falling-edge design guarantees exactly one event per hold (REQ-4.1, REQ-4.2, REQ-6.4).
Holds shorter than `minHoldMs` produce no event, suppressing natural blinks (REQ-4.4).

---

## Calibration Algorithm

```
Phase 1 - baseline (baselineDurationMs):
  Collect all sample scores.
  baselineMean = mean(scores)
  baselineStdDev = stdDev(scores)
  blinkEntryThreshold = baselineMean + 2 * baselineStdDev

Phase 2 - deliberate blinks (blinkCount = 3):
  Wait for score > blinkEntryThreshold to enter blink.
  Track peak score during the above-threshold run.
  On falling edge below blinkEntryThreshold: record peak, increment count.
  Repeat until blinkCount peaks recorded.

Phase 3 - compute result:
  closedEyeMean = mean(peaks)
  threshold = (baselineMean + closedEyeMean) / 2
  separation = closedEyeMean - baselineMean
  spread = baselineStdDev + stdDev(peaks)
  confidence = clamp(separation / max(spread, 0.001), 0, 1)
  emit CalibrationResult { threshold, baselineMean, baselineStdDev,
                           closedEyeMean, confidence }
```

---

## False-Positive Tracking

The application calls `processor.confirmSelection(intentional: boolean)` after each SELECT.
The processor maintains a rolling window of the last 20 results.

```
confirmSelection(intentional):
  falsePositiveWindow.push(intentional)
  if falsePositiveWindow.length > 20:
    falsePositiveWindow.shift()
  fpRate = falsePositiveWindow.filter(x => !x).length / falsePositiveWindow.length
  if fpRate > 0.1:
    state.recalibrationNeeded = true  // attached to next IntentEvent
```

---

## Keyboard Adapter

```
onKeyDown(event):
  if event.key !== config.triggerKey or poller is running: return
  poller = setInterval(() => emitSample(1.0), 1000/60)

onKeyUp(event):
  if event.key !== config.triggerKey: return
  clearInterval(poller); poller = null
  emitSample(0.0)
```

Synthesizing samples at 60 Hz gives the processor enough resolution to measure hold duration
against `minHoldMs = 300 ms` without accumulating significant timing error.

---

## Blink Adapter

```
async start():
  stream = await navigator.mediaDevices.getUserMedia({ video: true })
  landmarker = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: WASM_PATH, delegate: "GPU" },
    outputFaceBlendshapes: true,
    runningMode: "VIDEO",
    numFaces: 1,
  })
  video.srcObject = stream
  requestAnimationFrame(tick)

tick(timestamp):
  result = landmarker.detectForVideo(video, timestamp)
  if result.faceBlendshapes.length > 0:
    left  = blendshapeScore(result, "eyeBlinkLeft")
    right = blendshapeScore(result, "eyeBlinkRight")
    score = clamp((left + right) / 2, 0, 1)
  else:
    score = 0
  sampleHandler({ score, timestampMs: timestamp, source: "blink" })
  if running: requestAnimationFrame(tick)
```

All MediaPipe imports stay inside `BlinkAdapter.ts` (REQ-3.5). The processor and all tests
import from `signal/types.ts` and `SignalProcessor.ts` only.

---

## Error Handling

| Failure                              | Behavior                                               |
| ------------------------------------ | ------------------------------------------------------ |
| `getUserMedia` rejected              | Call `onError`; `running = false`.                     |
| FaceLandmarker load fails            | Call `onError`; `running = false`.                     |
| Camera track ends mid-session        | `track.onended` calls `onError` and stops the adapter. |
| `score` is NaN or out of range       | Clamped to 0 before processing; never thrown.          |
| Calibration: timeout before 3 blinks | Emit result with `confidence = 0`, `phase = "error"`.  |

---

## Performance Budgets

- Select event to `IntentEvent` emission: processor adds zero async overhead; emission is
  synchronous on the falling edge of the hold, well within the 100 ms budget (project plan, section 15).
- The 300 ms `minHoldMs` is deliberate latency for accuracy, not a performance issue.
- MediaPipe model loads during calibration, not on the selection path.
- Keyboard adapter: at most one 16 ms polling interval between keydown and first sample.

---

## Correctness Properties (fast-check)

All properties live in
`packages/planchette-core/tests/signal/SignalProcessor.property.test.ts`.

**P-SIG-1: No SELECT below minHoldMs**
For any sample stream where every above-threshold run is strictly shorter than `minHoldMs`, the
processor emits zero SELECT events.

**P-SIG-2: At most one event per hold**
For any contiguous above-threshold run, the processor emits at most one `IntentEvent` total
before the next below-threshold sample.

**P-SIG-3: UNDO suppresses SELECT**
If a hold reaches `longHoldMs`, the processor emits UNDO and does NOT emit SELECT for the
same hold.

**P-SIG-4: Refractory period respected**
After any `IntentEvent` at time T, no further event is emitted for samples with
`timestampMs < T + refractoryMs`.

**P-SIG-5: Determinism**
The same sequence of `(score, timestampMs)` pairs with the same `ProcessorConfig` always
produces the identical sequence of outputs.

**P-SIG-6: Threshold boundary**
Samples with `score >= threshold` count as above-threshold; samples with `score < threshold`
count as below-threshold.
