import { useEffect, useRef, type JSX } from 'react';
import type { SignalSample } from '@planchette/core';
import styles from './CameraView.module.css';

export interface CameraViewProps {
  /** Returns the live camera stream once the camera is running. */
  getStream: () => MediaStream | null;
  /** Live blink scores (0 open, 1 closed). Returns unsubscribe. */
  subscribe: (listener: (sample: SignalSample) => void) => () => void;
  /** Score at which a blink selects. */
  threshold: number;
  size?: 'small' | 'large';
}

const BLINK_FLASH_MS = 350;

/**
 * What the camera sees, mirrored like a mirror, with a meter of how closed the eyes are and a
 * mark where a blink counts. The frame flashes ember on every blink that selects.
 */
export function CameraView({
  getStream,
  subscribe,
  threshold,
  size = 'small',
}: CameraViewProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);

  // The stream appears once the camera and model have started: look for it until then.
  useEffect(() => {
    let attached: MediaStream | null = null;
    const attach = (): void => {
      const stream = getStream();
      const video = videoRef.current;
      if (stream !== null && video !== null && stream !== attached) {
        attached = stream;
        video.srcObject = stream;
        void video.play().catch(() => undefined);
        rootRef.current?.setAttribute('data-live', 'true');
      }
    };
    attach();
    const timer = window.setInterval(attach, 400);
    return () => {
      window.clearInterval(timer);
    };
  }, [getStream]);

  // Samples arrive every frame: update the meter directly instead of re-rendering.
  useEffect(() => {
    let closed = false;
    let flashTimer: number | undefined;
    const unsubscribe = subscribe((sample) => {
      const fill = fillRef.current;
      if (fill !== null) fill.style.scale = `${String(Math.min(1, sample.score))} 1`;
      const nowClosed = sample.score >= threshold;
      if (nowClosed && !closed) {
        const root = rootRef.current;
        root?.setAttribute('data-blink', 'true');
        window.clearTimeout(flashTimer);
        flashTimer = window.setTimeout(() => {
          root?.removeAttribute('data-blink');
        }, BLINK_FLASH_MS);
      }
      closed = nowClosed;
    });
    return () => {
      unsubscribe();
      window.clearTimeout(flashTimer);
    };
  }, [subscribe, threshold]);

  return (
    <div ref={rootRef} className={styles.camera} data-size={size}>
      <video
        ref={videoRef}
        className={styles.video}
        muted
        playsInline
        aria-label="Camera preview"
      />
      <span className={styles.waiting}>Starting camera</span>
      <span className={styles.badge}>Blink</span>
      <span className={styles.meter} aria-hidden="true">
        <span ref={fillRef} className={styles.fill} />
        <span className={styles.mark} style={{ left: `${String(threshold * 100)}%` }} />
      </span>
    </div>
  );
}
