// packages/planchette-core/tests/signal/BlinkAdapter.test.ts
//
// Mocks @mediapipe/tasks-vision and navigator.mediaDevices.getUserMedia so the
// BlinkAdapter can be tested without a camera or the MediaPipe bundle.
//
// BlinkAdapter.start() is async; tests await it and then advance requestAnimationFrame
// manually.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { SignalSample } from '../../src/signal/types.js';

// ---------------------------------------------------------------------------
// Hoisted mock state (must be declared before vi.mock, using vi.hoisted)
// ---------------------------------------------------------------------------

interface FakeLandmarkerResult {
  faceBlendshapes: Array<{
    categories: Array<{ categoryName: string; score: number }>;
  }>;
}

const { fakeLandmarker } = vi.hoisted(() => {
  const inner = {
    detectForVideo: vi.fn((_video: unknown, _ts: number): FakeLandmarkerResult => {
      return { faceBlendshapes: [] };
    }),
    close: vi.fn(),
  };
  return { fakeLandmarker: inner };
});

// ---------------------------------------------------------------------------
// Mock @mediapipe/tasks-vision
// ---------------------------------------------------------------------------

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn().mockResolvedValue({}),
  },
  FaceLandmarker: {
    createFromOptions: vi.fn().mockResolvedValue(fakeLandmarker),
    FACE_LANDMARKS_TESSELATION: {},
  },
}));

// ---------------------------------------------------------------------------
// Mock navigator.mediaDevices.getUserMedia
// ---------------------------------------------------------------------------

function makeFakeStream(): MediaStream {
  const track = {
    stop: vi.fn(),
    onended: null as ((event: Event) => void) | null,
  } as unknown as MediaStreamTrack;

  return {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
}

// ---------------------------------------------------------------------------
// Controllable rAF stub (Node has no requestAnimationFrame)
// ---------------------------------------------------------------------------

let rafCallback: ((ts: number) => void) | null = null;
let rafIdCounter = 1;

function installRafStubs(): void {
  vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void): number => {
    rafCallback = cb;
    return rafIdCounter++;
  });
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn((): void => {
      rafCallback = null;
    }),
  );
}

/** Runs one pending animation frame with the given timestamp. */
function tickRaf(ts: number): void {
  const cb = rafCallback;
  rafCallback = null;
  cb?.(ts);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('BlinkAdapter', () => {
  let samples: SignalSample[];
  let errors: Error[];
  let fakeStream: MediaStream;

  beforeEach(() => {
    samples = [];
    errors = [];
    fakeStream = makeFakeStream();

    // Reset per-test landmarker state.
    fakeLandmarker.detectForVideo.mockReset();
    fakeLandmarker.detectForVideo.mockImplementation(
      (_video: unknown, _ts: number): FakeLandmarkerResult => ({ faceBlendshapes: [] }),
    );
    fakeLandmarker.close.mockReset();

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        },
      },
      configurable: true,
      writable: true,
    });

    // Stub document.createElement for the video element.
    vi.stubGlobal('document', {
      createElement: vi.fn((_tag: string) => ({
        srcObject: null,
        playsInline: false,
        muted: false,
        play: vi.fn().mockResolvedValue(undefined),
      })),
    });

    installRafStubs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // -------------------------------------------------------------------------
  // Score = mean of eyeBlinkLeft and eyeBlinkRight
  // -------------------------------------------------------------------------

  it('score is mean of eyeBlinkLeft and eyeBlinkRight blendshapes', async () => {
    fakeLandmarker.detectForVideo.mockImplementation((): FakeLandmarkerResult => ({
      faceBlendshapes: [
        {
          categories: [
            { categoryName: 'eyeBlinkLeft', score: 0.6 },
            { categoryName: 'eyeBlinkRight', score: 0.8 },
          ],
        },
      ],
    }));

    const { BlinkAdapter } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const adapter = new BlinkAdapter();
    adapter.onSample((s) => samples.push(s));
    adapter.onError((e) => errors.push(e));

    await adapter.start();
    tickRaf(100);

    expect(errors).toHaveLength(0);
    expect(samples).toHaveLength(1);
    expect(samples[0]?.score).toBeCloseTo((0.6 + 0.8) / 2, 5);
    expect(samples[0]?.source).toBe('blink');

    adapter.stop();
  });

  // -------------------------------------------------------------------------
  // Score = 0 when no face detected
  // -------------------------------------------------------------------------

  it('emits score 0 when no face is detected in a frame', async () => {
    // detectForVideo already mocked to return empty faceBlendshapes.

    const { BlinkAdapter } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const adapter = new BlinkAdapter();
    adapter.onSample((s) => samples.push(s));
    adapter.onError((e) => errors.push(e));

    await adapter.start();
    tickRaf(200);

    expect(samples).toHaveLength(1);
    expect(samples[0]?.score).toBe(0);

    adapter.stop();
  });

  // -------------------------------------------------------------------------
  // onError called when getUserMedia rejects
  // -------------------------------------------------------------------------

  it('calls onError when getUserMedia rejects', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')),
        },
      },
      configurable: true,
      writable: true,
    });

    const { BlinkAdapter } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const adapter = new BlinkAdapter();
    adapter.onSample((s) => samples.push(s));
    adapter.onError((e) => errors.push(e));

    await adapter.start();

    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toMatch(/permission|camera/i);
    expect(samples).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // stop() cancels the rAF loop
  // -------------------------------------------------------------------------

  it('stop() cancels the animation frame loop so no further samples are emitted', async () => {
    const { BlinkAdapter } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const adapter = new BlinkAdapter();
    adapter.onSample((s) => samples.push(s));
    adapter.onError((e) => errors.push(e));

    await adapter.start();
    tickRaf(100);
    const countBefore = samples.length;

    adapter.stop();
    // rAF callback should be null or no-op after stop.
    tickRaf(200);
    expect(samples.length).toBe(countBefore);
  });

  it('stop() calls close() on the FaceLandmarker', async () => {
    const { BlinkAdapter } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const adapter = new BlinkAdapter();
    adapter.onSample((s) => samples.push(s));
    adapter.onError((e) => errors.push(e));

    await adapter.start();
    adapter.stop();

    expect(fakeLandmarker.close).toHaveBeenCalledOnce();
  });
});

describe('faceGeometry', () => {
  // A flat mesh: every point at the frame center, with the eye corners spread out.
  const mesh = (): Array<{ x: number; y: number }> => {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    points[0] = { x: 0.3, y: 0.2 };
    points[1] = { x: 0.7, y: 0.8 };
    points[33] = { x: 0.35, y: 0.4 };
    points[133] = { x: 0.45, y: 0.42 };
    points[362] = { x: 0.55, y: 0.42 };
    points[263] = { x: 0.65, y: 0.4 };
    return points;
  };

  it('returns null for a mesh too short to hold the eyes', async () => {
    const { faceGeometry } = await import('../../src/signal/adapters/BlinkAdapter.js');
    expect(faceGeometry([{ x: 0, y: 0 }], 0, 0)).toBeNull();
  });

  it('boxes the face around every point and each eye around its own points', async () => {
    const { faceGeometry } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const g = faceGeometry(mesh(), 0.2, 0.9);
    expect(g).not.toBeNull();
    if (g === null) return;
    expect(g.face.x).toBeLessThanOrEqual(0.3);
    expect(g.face.x + g.face.w).toBeGreaterThanOrEqual(0.7);
    // The person's right eye sits on the left of the unmirrored frame.
    expect(g.rightEye.x + g.rightEye.w / 2).toBeLessThan(g.leftEye.x + g.leftEye.w / 2);
    expect(g.rightEye.x).toBeLessThanOrEqual(0.35);
    expect(g.leftEye.x + g.leftEye.w).toBeGreaterThanOrEqual(0.65);
    expect(g.rightEye.h).toBeGreaterThan(0);
    expect(g.leftClosed).toBe(0.2);
    expect(g.rightClosed).toBe(0.9);
  });

  it('clamps how closed each eye is to 0..1', async () => {
    const { faceGeometry } = await import('../../src/signal/adapters/BlinkAdapter.js');
    const g = faceGeometry(mesh(), -1, 3);
    expect(g?.leftClosed).toBe(0);
    expect(g?.rightClosed).toBe(1);
  });
});
