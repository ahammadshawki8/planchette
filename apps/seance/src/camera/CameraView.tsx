import { useEffect, useRef, type JSX } from 'react';
import type { FaceGeometry, FrameBox, SignalSample } from '@planchette/core';
import styles from './CameraView.module.css';

/** A large floating copy of the camera view; click it or press Escape to close. */
export function CameraPopout(props: CameraViewProps & { onClose: () => void }): JSX.Element {
  const { onClose, ...view } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div className={styles.popout} data-switch-ignore="">
      <CameraView {...view} size="large" onClick={onClose} label="Close the large camera view" />
      <p className={styles.popoutHint}>Keep your whole face in view. Click to close.</p>
    </div>
  );
}

export interface CameraViewProps {
  /** Returns the live camera stream once the camera is running. */
  getStream: () => MediaStream | null;
  /** Live blink scores (0 open, 1 closed). Returns unsubscribe. */
  subscribe: (listener: (sample: SignalSample) => void) => () => void;
  /** Score at which a blink selects. */
  threshold: number;
  size?: 'small' | 'column' | 'large';
  /** When given, the view is a button (for example to pop out a bigger view). */
  onClick?: () => void;
  label?: string;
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
  onClick,
  label = 'Camera preview',
}: CameraViewProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<SVGSVGElement>(null);
  const leftLabelRef = useRef<HTMLSpanElement>(null);
  const rightLabelRef = useRef<HTMLSpanElement>(null);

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
      drawTracking(
        trackRef.current,
        leftLabelRef.current,
        rightLabelRef.current,
        sample.face,
        threshold,
      );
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
    <div
      ref={rootRef}
      className={styles.camera}
      data-size={size}
      data-clickable={onClick !== undefined}
      data-switch-ignore=""
      role={onClick !== undefined ? 'button' : undefined}
      tabIndex={onClick !== undefined ? 0 : undefined}
      aria-label={label}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick !== undefined && e.key === 'Enter') onClick();
      }}
    >
      <video ref={videoRef} className={styles.video} muted playsInline />
      <svg
        ref={trackRef}
        className={styles.tracking}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect data-part="face" className={styles.faceBox} />
        <path data-part="left" className={styles.eyeBox} />
        <path data-part="right" className={styles.eyeBox} />
      </svg>
      <span ref={leftLabelRef} className={styles.eyeLabel} aria-hidden="true" />
      <span ref={rightLabelRef} className={styles.eyeLabel} aria-hidden="true" />
      <span className={styles.waiting}>Starting camera</span>
      <span className={styles.badge}>Blink</span>
      <span className={styles.meter} aria-hidden="true">
        <span ref={fillRef} className={styles.fill} />
        <span className={styles.mark} style={{ left: `${String(threshold * 100)}%` }} />
      </span>
    </div>
  );
}

/** Corner brackets around a box, in the overlay's 0..100 space. */
function brackets(b: FrameBox): string {
  const x = b.x * 100;
  const y = b.y * 100;
  const w = b.w * 100;
  const h = b.h * 100;
  const cx = Math.min(w, h * 1.6) * 0.3;
  const cy = Math.min(h, w) * 0.4;
  return [
    `M${String(x)} ${String(y + cy)}V${String(y)}H${String(x + cx)}`,
    `M${String(x + w - cx)} ${String(y)}H${String(x + w)}V${String(y + cy)}`,
    `M${String(x + w)} ${String(y + h - cy)}V${String(y + h)}H${String(x + w - cx)}`,
    `M${String(x + cx)} ${String(y + h)}H${String(x)}V${String(y + h - cy)}`,
  ].join('');
}

/** Mirrors a frame box, since the preview is shown like a mirror. */
function mirror(b: FrameBox): FrameBox {
  return { x: 1 - b.x - b.w, y: b.y, w: b.w, h: b.h };
}

/**
 * Draws the tracking overlay straight onto the DOM (samples arrive every frame): a thin box
 * around the face, brackets around each eye that turn ember as it closes, and how open each is.
 */
function drawTracking(
  svg: SVGSVGElement | null,
  leftLabel: HTMLSpanElement | null,
  rightLabel: HTMLSpanElement | null,
  face: FaceGeometry | undefined,
  threshold: number,
): void {
  if (svg === null) return;
  const visible = face !== undefined;
  svg.toggleAttribute('data-tracking', visible);
  for (const label of [leftLabel, rightLabel]) label?.toggleAttribute('data-tracking', visible);
  if (face === undefined) return;
  const faceBox = mirror(face.face);
  const rect = svg.querySelector('[data-part="face"]');
  rect?.setAttribute('x', String(faceBox.x * 100));
  rect?.setAttribute('y', String(faceBox.y * 100));
  rect?.setAttribute('width', String(faceBox.w * 100));
  rect?.setAttribute('height', String(faceBox.h * 100));
  const eyes: [string, FrameBox, number, HTMLSpanElement | null][] = [
    ['left', mirror(face.leftEye), face.leftClosed, leftLabel],
    ['right', mirror(face.rightEye), face.rightClosed, rightLabel],
  ];
  for (const [part, box, closed, label] of eyes) {
    const path = svg.querySelector(`[data-part="${part}"]`);
    path?.setAttribute('d', brackets(box));
    path?.toggleAttribute('data-closed', closed >= threshold);
    if (label !== null) {
      label.style.left = `${String(box.x * 100)}%`;
      label.style.top = `${String((box.y + box.h) * 100)}%`;
      label.textContent =
        closed >= threshold ? 'BLINK' : `${String(Math.round((1 - closed) * 100))}%`;
      label.toggleAttribute('data-closed', closed >= threshold);
    }
  }
}
