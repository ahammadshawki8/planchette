import { useEffect, useRef, useSyncExternalStore, type JSX } from 'react';
import { serialSwitch, type SerialSwitch } from './serialSwitch.js';
import styles from './SwitchMonitor.module.css';

/** How much signal history the trace shows. */
const WINDOW_MS = 6000;

/**
 * A live monitor for the hardware switch, shown under the saved phrases while a board is
 * connected: a scrolling trace of the signal (high while pressed), a status light and the
 * number of presses. It plays the part the camera preview plays for blinks.
 */
export function SwitchMonitor({ device = serialSwitch }: { device?: SerialSwitch }): JSX.Element {
  const status = useSyncExternalStore(device.subscribe, device.getStatus);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Each change of the signal, newest last: [time, pressed].
  const edgesRef = useRef<[number, boolean][]>([]);

  useEffect(() => {
    const edges = edgesRef.current;
    const last = edges[edges.length - 1];
    if (last === undefined || last[1] !== status.pressed)
      edges.push([performance.now(), status.pressed]);
    const cutoff = performance.now() - WINDOW_MS * 2;
    while (edges.length > 2 && (edges[1]?.[0] ?? 0) < cutoff) edges.shift();
  }, [status.pressed]);

  useEffect(() => {
    let raf = 0;
    const draw = (): void => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d') ?? null;
      if (canvas !== null && ctx !== null) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        // Grid.
        ctx.strokeStyle = 'rgb(255 255 255 / 6%)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
          const x = Math.round((w * i) / 6) + 0.5;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        const now = performance.now();
        const top = h * 0.22;
        const low = h * 0.82;
        const xAt = (t: number): number => w - ((now - t) / WINDOW_MS) * w;
        const edges = edgesRef.current;
        // The trace, as a square wave.
        ctx.beginPath();
        let level = edges[0]?.[1] === true ? top : low;
        ctx.moveTo(0, level);
        for (const [t, pressed] of edges) {
          const x = Math.max(0, xAt(t));
          ctx.lineTo(x, level);
          level = pressed ? top : low;
          ctx.lineTo(x, level);
        }
        ctx.lineTo(w, level);
        ctx.strokeStyle = '#ff7a1a';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgb(255 122 26 / 70%)';
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.shadowBlur = 0;
        // Fill under the high parts.
        ctx.lineTo(w, low);
        ctx.lineTo(0, low);
        ctx.closePath();
        ctx.fillStyle = 'rgb(255 122 26 / 10%)';
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, []);

  const connected = status.state === 'connected';
  return (
    <div className={styles.monitor} data-pressed={status.pressed} data-switch-ignore="">
      <div className={styles.head}>
        <span
          className={styles.light}
          data-state={status.state}
          data-pressed={status.pressed}
          aria-hidden="true"
        />
        <span className={styles.title}>Switch</span>
        <span className={styles.count} role="status">
          {connected
            ? `${String(status.presses)} ${status.presses === 1 ? 'press' : 'presses'}`
            : 'Not connected'}
        </span>
      </div>
      <canvas ref={canvasRef} className={styles.trace} aria-hidden="true" />
      <span className={styles.badge}>Press</span>
      <span className={styles.axis} aria-hidden="true">
        <span>-6 s</span>
        <span>now</span>
      </span>
    </div>
  );
}
