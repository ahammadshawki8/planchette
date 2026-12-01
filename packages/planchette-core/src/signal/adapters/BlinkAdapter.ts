// packages/planchette-core/src/signal/adapters/BlinkAdapter.ts
//
// All MediaPipe and getUserMedia usage is confined to this file. The processor,
// chooser and predictor never import from here.

import type { FaceLandmarker, FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import type { SignalAdapter, SignalSample, SignalSource } from '../types.js';

// The model is served from a CDN so the core package stays lightweight.
// Callers may override with a local path for offline use.
const DEFAULT_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

function getBlendshapeScore(result: FaceLandmarkerResult, name: string): number {
  const shape = result.faceBlendshapes[0];
  if (shape === undefined) return 0;
  const cat = shape.categories.find((c) => c.categoryName === name);
  return cat?.score ?? 0;
}

/**
 * Emits `SignalSample` values based on MediaPipe FaceLandmarker eye-blink blendshapes.
 *
 * MediaPipe is loaded lazily via dynamic import when `start()` is called, so
 * the core package bundle is unaffected for non-camera users.
 *
 * Score = `(eyeBlinkLeft + eyeBlinkRight) / 2`, clamped to [0, 1].
 * When no face is detected the score is 0, keeping the sample stream continuous.
 */
export class BlinkAdapter implements SignalAdapter {
  readonly source: SignalSource = 'blink';

  private sampleHandler: ((sample: SignalSample) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;
  private running = false;
  private landmarker: FaceLandmarker | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;

  private readonly modelPath: string;

  constructor(modelPath: string = DEFAULT_MODEL_PATH) {
    this.modelPath = modelPath;
  }

  /** The live camera stream while running (for an on-screen preview), otherwise null. */
  get mediaStream(): MediaStream | null {
    return this.stream;
  }

  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  onError(handler: (error: Error) => void): void {
    this.errorHandler = handler;
  }

  /**
   * Requests camera access and loads the MediaPipe FaceLandmarker model.
   * On failure, calls `onError` and leaves the adapter in a stopped state.
   */
  async start(): Promise<void> {
    if (this.running) return;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
    } catch (err) {
      this.reportError(
        err instanceof Error ? err : new Error('Camera permission denied or unavailable.'),
      );
      return;
    }

    this.stream = stream;

    let vision: typeof import('@mediapipe/tasks-vision');
    try {
      // Dynamic import isolates the MediaPipe bundle from the rest of the core.
      vision = await import('@mediapipe/tasks-vision');
    } catch (err) {
      this.stopStream();
      this.reportError(
        err instanceof Error ? err : new Error('Failed to load MediaPipe tasks-vision.'),
      );
      return;
    }

    let landmarker: FaceLandmarker;
    try {
      const filesetResolver = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
      );
      landmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: this.modelPath,
          delegate: 'GPU',
        },
        outputFaceBlendshapes: true,
        runningMode: 'VIDEO',
        numFaces: 1,
      });
    } catch (err) {
      this.stopStream();
      this.reportError(
        err instanceof Error ? err : new Error('Failed to initialize FaceLandmarker.'),
      );
      return;
    }

    this.landmarker = landmarker;
    this.running = true;

    // Build a hidden video element to feed frames to the landmarker.
    const video = document.createElement('video');
    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;

    // Detect camera disconnect mid-session.
    const track = stream.getVideoTracks()[0];
    if (track !== undefined) {
      track.onended = () => {
        this.reportError(new Error('Camera track ended unexpectedly.'));
        this.stop();
      };
    }

    await video.play();
    this.tick(video);
  }

  /**
   * Stops the animation frame loop, releases the camera track, and closes the
   * FaceLandmarker instance.
   */
  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopStream();
    if (this.landmarker !== null) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }

  private tick(video: HTMLVideoElement): void {
    if (!this.running || this.landmarker === null) return;

    this.rafId = requestAnimationFrame((timestamp) => {
      if (!this.running || this.landmarker === null) return;

      let score = 0;
      try {
        const result = this.landmarker.detectForVideo(video, timestamp);
        if (result.faceBlendshapes.length > 0) {
          const left = getBlendshapeScore(result, 'eyeBlinkLeft');
          const right = getBlendshapeScore(result, 'eyeBlinkRight');
          score = Math.max(0, Math.min(1, (left + right) / 2));
        }
      } catch {
        score = 0;
      }

      if (this.sampleHandler !== null) {
        this.sampleHandler({ score, timestampMs: timestamp, source: 'blink' });
      }

      this.tick(video);
    });
  }

  private stopStream(): void {
    if (this.stream !== null) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }

  private reportError(error: Error): void {
    this.running = false;
    if (this.errorHandler !== null) {
      this.errorHandler(error);
    }
  }
}
