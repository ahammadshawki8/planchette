# core-signal: Requirements

Covers features C1 and C3 from the project plan, section 9.1 and the signal pipeline design in Section 11.1.

---

## 1. Signal Adapter Interface

**REQ-1.1** WHEN a consumer calls `adapter.start()`, THE SYSTEM SHALL begin delivering raw signal
samples to the registered `onSample` callback at the adapter's native rate until `adapter.stop()`
is called.

**REQ-1.2** WHEN a consumer calls `adapter.stop()`, THE SYSTEM SHALL cease delivering samples and
release any held resources (camera, event listeners) within 200 ms.

**REQ-1.3** THE SYSTEM SHALL define a `SignalAdapter` interface with the methods `start`,
`stop`, and `onSample`, so that any new adapter (brow, cheek, sound) can be added without
changing the processor or chooser.

**REQ-1.4** WHILE an adapter is running, IF the underlying source becomes unavailable (camera
disconnected, permission revoked), THE SYSTEM SHALL call the registered `onError` callback and
stop delivering samples; it SHALL NOT throw an unhandled exception.

**REQ-1.5** THE SYSTEM SHALL export a `SignalSample` type carrying at minimum a numeric `score`
in the range 0 to 1, a `timestampMs` from `performance.now()`, and a `source` string identifying
the adapter kind.

---

## 2. Keyboard/Switch Adapter (P0)

**REQ-2.1** WHEN the keyboard adapter is started and a qualifying keydown event fires on the
configured key (default `Space`), THE SYSTEM SHALL begin emitting samples with `score = 1` at a
rate of at least 60 samples per second for the duration the key is held.

**REQ-2.2** WHEN the key is released, THE SYSTEM SHALL emit one final sample with `score = 0`
and stop the high-score stream.

**REQ-2.3** THE SYSTEM SHALL allow the trigger key to be configured at construction time so that
USB switch devices mapped to any key work without code changes.

**REQ-2.4** WHILE the keyboard adapter is running, IF `adapter.stop()` is called, THE SYSTEM
SHALL remove the keydown and keyup listeners and emit no further samples.

---

## 3. Blink Adapter (P0)

**REQ-3.1** WHEN the blink adapter is started, THE SYSTEM SHALL request camera access via
`getUserMedia({ video: true })` and load the MediaPipe FaceLandmarker model with blendshapes
enabled.

**REQ-3.2** WHILE the blink adapter is running, THE SYSTEM SHALL emit one `SignalSample` per
video frame carrying `score = (eyeBlinkLeft + eyeBlinkRight) / 2` clamped to [0, 1] and the
frame timestamp from the FaceLandmarker result.

**REQ-3.3** IF no face is detected in a frame, THE SYSTEM SHALL emit a sample with `score = 0`
rather than dropping the frame, so the processor sees a continuous stream.

**REQ-3.4** WHEN `adapter.stop()` is called, THE SYSTEM SHALL stop the video track and release
the FaceLandmarker instance.

**REQ-3.5** THE SYSTEM SHALL isolate all MediaPipe imports inside the blink adapter module so
that the processor, chooser, and predictor can be imported and tested without loading the
MediaPipe bundle.

---

## 4. Signal Processor

**REQ-4.1** WHEN the processor receives a contiguous run of samples all above the calibrated
`threshold` for at least `minHoldMs` milliseconds (default 300 ms), THE SYSTEM SHALL emit exactly
one `IntentEvent` of kind `SELECT`.

**REQ-4.2** WHEN the processor receives a contiguous run of samples all above `threshold` for at
least `longHoldMs` milliseconds (default 1000 ms), THE SYSTEM SHALL emit exactly one
`IntentEvent` of kind `UNDO` and suppress the `SELECT` that would otherwise be emitted for the
same hold.

**REQ-4.3** WHEN a `SELECT` or `UNDO` event is emitted, THE SYSTEM SHALL enter a refractory
period of `refractoryMs` milliseconds (default 600 ms) during which no further intent events are
emitted regardless of the sample stream.

**REQ-4.4** IF a run of above-threshold samples ends before `minHoldMs` elapses, THE SYSTEM
SHALL NOT emit any intent event (natural blink suppression; natural blinks are approximately
100 ms to 150 ms in duration).

**REQ-4.5** THE SYSTEM SHALL expose `minHoldMs`, `longHoldMs`, `refractoryMs`, and `threshold`
as configurable constructor parameters with the defaults in REQ-4.1 to REQ-4.3.

**REQ-4.6** THE SYSTEM SHALL implement the processor as a pure function of its configuration and
the incoming sample stream, with no dependency on real time, so that unit and property tests can
inject synthetic sample arrays without a camera or timer mocks.

**REQ-4.7** WHEN the processor is reset via `processor.reset()`, THE SYSTEM SHALL discard any
in-progress hold and clear the refractory state so the next sample is treated as a fresh start.

---

## 5. Calibration

**REQ-5.1** WHEN calibration is started, THE SYSTEM SHALL record the mean and standard deviation
of `score` values over a configurable `baselineDurationMs` window (default 2000 ms) while the
user's eyes are open, as the open-eye baseline.

**REQ-5.2** WHEN the baseline phase completes, THE SYSTEM SHALL instruct the user to perform
3 deliberate blinks and record the peak `score` of each blink above the baseline mean plus two
standard deviations.

**REQ-5.3** WHEN 3 deliberate blink peaks have been recorded, THE SYSTEM SHALL set
`threshold = (baselineMean + closedEyeMean) / 2`, where `closedEyeMean` is the mean of the
3 peaks.

**REQ-5.4** THE SYSTEM SHALL emit a `CalibrationResult` carrying the computed `threshold`, the
`baselineMean`, the `closedEyeMean`, and a `confidence` value (0 to 1) based on the separation
between the two distributions (Fisher discriminant ratio, clamped to [0, 1]).

**REQ-5.5** WHILE the system is running, IF the false-positive rate (SELECT events not
immediately confirmed as intentional by the user) exceeds one in ten selections within a rolling
window of 20 selections, THE SYSTEM SHALL set a `recalibrationNeeded` flag on the next
`IntentEvent` so the UI can prompt the user to recalibrate.

**REQ-5.6** THE SYSTEM SHALL allow calibration data to be serialized to and deserialized from a
plain JSON object so that it persists across page reloads without depending on a specific storage
API.

---

## 6. Safety and Accessibility

**REQ-6.1** THE SYSTEM SHALL ensure that the keyboard/switch adapter is fully functional without
a webcam or any camera permission, satisfying the single-switch accessibility requirement from
the project plan, section 1.9.

**REQ-6.2** WHEN the blink adapter fails to obtain camera permission or fails to load the
MediaPipe model, THE SYSTEM SHALL call `onError` with a descriptive error and leave the system
in a state where the keyboard adapter can still be started.

**REQ-6.3** THE SYSTEM SHALL NOT emit any intent event without at least `minHoldMs` of sustained
above-threshold signal, ensuring no involuntary action can be triggered by noise or a brief
unintentional muscle movement.

**REQ-6.4** THE SYSTEM SHALL guarantee that at most one intent event is emitted per deliberate
hold, preventing accidental double selections.
