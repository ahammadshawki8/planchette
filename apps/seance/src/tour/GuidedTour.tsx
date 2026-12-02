import { useCallback, useEffect, useRef, useState, type CSSProperties, type JSX } from 'react';
import { SignalProcessor, type SignalSample } from '@planchette/core';
import { useSeance } from '../engine/context.js';
import { Ghost, type GhostMood } from '../guide/Ghost.js';
import { humLine } from '../sound/wispVoice.js';
import { whenAudioReady } from '../sound/audio.js';
import styles from './GuidedTour.module.css';

interface Step {
  /** The `data-tour` element to spotlight; none dims the whole screen. */
  target?: string;
  title: string;
  text: string;
  mood: GhostMood;
  /** The board stays live and the step ends when the person picks something. */
  practice?: boolean;
}

/**
 * The guided tour, the way a game introduces its world: Wisp spotlights one part of the screen
 * at a time and explains it in a line or two. The person sets the pace (switch, blink, Enter or
 * Next); nothing advances on a timer. One step is hands-on, on the real board.
 */
export const TOUR_STEPS: readonly Step[] = [
  {
    title: 'Hi, I am Wisp',
    text: 'I live in this board. Planchette lets you talk with a single switch or a slow blink. Want me to show you around?',
    mood: 'wave',
  },
  {
    target: 'message',
    title: 'Your message',
    text: 'Everything you spell shows up here, big enough for the people around you to read. I whisper tips just above it.',
    mood: 'idle',
  },
  {
    target: 'board',
    title: 'The spirit board',
    text: 'Letters light up in groups, one group at a time. When the group with your letter glows, you choose it.',
    mood: 'idle',
  },
  {
    target: 'board',
    title: 'Your turn',
    text: 'Try it now. When your letter glows, hold Space for half a second, or blink slowly. Keep going until a letter lands in your message.',
    mood: 'thinking',
    practice: true,
  },
  {
    target: 'planchette',
    title: 'The planchette',
    text: 'The planchette points at what I think you mean. If it is already on your letter, choose right away.',
    mood: 'idle',
  },
  {
    target: 'board',
    title: 'Oops, undo',
    text: 'Picked the wrong thing? Hold a little longer, about a second, and it is undone.',
    mood: 'alert',
  },
  {
    target: 'saved',
    title: 'Saved phrases',
    text: 'Your everyday sentences, one choice away. You can change them in Settings.',
    mood: 'idle',
  },
  {
    target: 'suggestions',
    title: 'Suggestions',
    text: 'I guess how your sentence ends. The top three are whole phrases, the rest are words.',
    mood: 'thinking',
  },
  {
    target: 'goodbye',
    title: 'Say it out loud',
    text: 'When your message is ready, choose GOODBYE, then once more to confirm. Nothing is spoken by accident.',
    mood: 'speaking',
  },
  {
    target: 'listen',
    title: 'Listen',
    text: 'Your partner can press Listen and ask a question. I will suggest answers that fit.',
    mood: 'idle',
  },
  {
    target: 'switcher',
    title: 'Pain map',
    text: 'In a hurry to say what hurts? The pain map asks where, how much and what kind.',
    mood: 'alert',
  },
  {
    target: 'settings',
    title: 'Settings',
    text: 'Speed, voice, calm mode and privacy live here. Calm mode makes everything quiet and still.',
    mood: 'idle',
  },
  {
    title: 'You are ready',
    text: 'That is everything. Want to watch me spell a whole message by myself?',
    mood: 'love',
  },
];

/** Milliseconds per character: about 80 characters a second, the pace of game dialogue. */
const TYPE_MS = 12;
const SPOT_PAD = 10;

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface GuidedTourProps {
  onClose: () => void;
  /** Runs the self-playing demo (the old tour) after the last step. */
  onShowDemo: () => void;
  /** Hands the switch to the tour (true) or back to the board (false). */
  pauseInput: (paused: boolean) => void;
  subscribe: (listener: (sample: SignalSample) => void) => () => void;
}

function targetRect(target: string | undefined): Rect | null {
  if (target === undefined) return null;
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (el === null) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    top: r.top - SPOT_PAD,
    left: r.left - SPOT_PAD,
    width: r.width + SPOT_PAD * 2,
    height: r.height + SPOT_PAD * 2,
  };
}

function prefersStill(): boolean {
  return (
    document.documentElement.getAttribute('data-mode') === 'calm' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

export function GuidedTour({
  onClose,
  onShowDemo,
  pauseInput,
  subscribe,
}: GuidedTourProps): JSX.Element {
  const composed = useSeance((s) => s.compose.text);
  // Where the tour is, and what the message said when this step began (practice compares).
  const [position, setPosition] = useState({ index: 0, composedAtStart: composed });
  const [skippedPractice, setSkippedPractice] = useState<number | null>(null);
  const [typed, setTyped] = useState({ text: '', n: 0 });
  const [rect, setRect] = useState<Rect | null>(null);

  const index = position.index;
  const step = TOUR_STEPS[index] ?? TOUR_STEPS[0]!;
  const last = index === TOUR_STEPS.length - 1;
  // Practice ends when something new lands in the message (or the person skips it).
  const practiceDone =
    step.practice === true && (composed !== position.composedAtStart || skippedPractice === index);
  const practicing = step.practice === true && !practiceDone;
  const text = practiceDone ? 'Nice! That is all it takes.' : step.text;
  const still = prefersStill();
  const shown = still ? text.length : typed.text === text ? typed.n : 0;
  const typing = shown < text.length;

  const goTo = useCallback(
    (next: number): void => {
      setPosition({
        index: Math.max(0, Math.min(TOUR_STEPS.length - 1, next)),
        composedAtStart: composed,
      });
    },
    [composed],
  );

  // The board listens during practice; the rest of the time the switch talks to the tour.
  useEffect(() => {
    pauseInput(!practicing);
  }, [practicing, pauseInput]);
  useEffect(() => () => pauseInput(false), [pauseInput]);

  // Typewriter, like game dialogue; still for calm mode and reduced motion.
  useEffect(() => {
    if (still) return undefined;
    // Driven by elapsed time, not by timer ticks: browsers slow fast timers down, so counting
    // ticks typed far slower than intended. Each frame shows what should be visible by now.
    const startedAt = performance.now();
    let frame = 0;
    const step = (): void => {
      const n = Math.min(text.length, Math.ceil((performance.now() - startedAt) / TYPE_MS));
      setTyped({ text, n });
      if (n < text.length) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [text, still]);

  // Wisp hums each line as it types, in the mood of the moment (off in Settings).
  const guideVoice = useSeance((s) => s.settings.guideVoice);
  // On a first visit the tour opens before any click; Wisp speaks as soon as audio is allowed.
  const [audioReady, setAudioReady] = useState(false);
  useEffect(
    () =>
      whenAudioReady(() => {
        setAudioReady(true);
      }),
    [],
  );
  const mood: GhostMood = practiceDone ? 'happy' : step.mood;
  useEffect(() => {
    if (!guideVoice || !audioReady) return undefined;
    return humLine(text, mood);
  }, [text, mood, guideVoice, audioReady]);

  // Follow the spotlighted element as the layout moves.
  useEffect(() => {
    const update = (): void => {
      setRect(targetRect(step.target));
    };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 250);
    window.addEventListener('resize', update);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
    };
  }, [step.target]);

  // Leaving: Wisp flies from the dialogue into its seat in the corner, then the tour closes.
  const portraitRef = useRef<HTMLDivElement>(null);
  const [flight, setFlight] = useState<{
    from: DOMRect;
    dx: number;
    dy: number;
    scale: number;
  } | null>(null);
  const leave = useCallback(
    (then?: () => void): void => {
      const from = portraitRef.current?.getBoundingClientRect();
      const seat = document.querySelector('[data-guide-seat]')?.getBoundingClientRect();
      if (from === undefined || seat === undefined || prefersStill()) {
        onClose();
        then?.();
        return;
      }
      setFlight({
        from,
        dx: seat.left + seat.width / 2 - (from.left + from.width / 2),
        dy: seat.top + seat.height / 2 - (from.top + from.height / 2),
        scale: seat.width / from.width,
      });
      window.setTimeout(() => {
        onClose();
        then?.();
      }, 950);
    },
    [onClose],
  );

  const advance = useCallback((): void => {
    if (typing) {
      setTyped({ text, n: text.length });
      return;
    }
    if (practicing) return;
    if (last) {
      leave();
      return;
    }
    goTo(index + 1);
  }, [typing, text, practicing, last, leave, goTo, index]);

  const back = useCallback((): void => {
    goTo(index - 1);
  }, [goTo, index]);

  // The person's own switch or blink moves the tour on; a long hold goes back.
  const advanceRef = useRef(advance);
  const backRef = useRef(back);
  const practicingRef = useRef(practicing);
  useEffect(() => {
    advanceRef.current = advance;
    backRef.current = back;
    practicingRef.current = practicing;
  }, [advance, back, practicing]);
  useEffect(() => {
    const processor = new SignalProcessor();
    return subscribe((sample) => {
      if (practicingRef.current) return;
      const intent = processor.processSample(sample, sample.timestampMs);
      if (intent?.kind === 'SELECT') advanceRef.current();
      if (intent?.kind === 'UNDO') backRef.current();
    });
  }, [subscribe]);

  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  }, [leave]);
  // The corner seat stays empty while Wisp is out giving the tour.
  useEffect(() => {
    document.documentElement.setAttribute('data-tour-open', 'true');
    return () => {
      document.documentElement.removeAttribute('data-tour-open');
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        leaveRef.current();
      } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        advanceRef.current();
      } else if (e.key === 'ArrowLeft') {
        backRef.current();
      } else if (e.key === ' ' && !practicingRef.current) {
        // Space is the switch: it must not also press whichever button has focus.
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.key === ' ' && !practicingRef.current) e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, []);

  // Dialogue sits opposite the spotlight, so it never covers what it talks about.
  const dialogAtTop = rect !== null && rect.top + rect.height / 2 > window.innerHeight * 0.55;

  if (flight !== null) {
    return (
      <div className={styles.tour}>
        <div
          className={styles.flyer}
          style={
            {
              top: flight.from.top,
              left: flight.from.left,
              width: flight.from.width,
              '--dx': `${String(flight.dx)}px`,
              '--dy': `${String(flight.dy)}px`,
              '--s': String(flight.scale),
            } as CSSProperties
          }
        >
          <Ghost mood="happy" size={flight.from.width} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.tour} data-switch-ignore="" data-practice={practicing}>
      <div
        className={styles.spot}
        data-empty={rect === null}
        style={
          rect === null
            ? undefined
            : { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
        }
      />

      <section
        key={step.target === undefined ? 'center' : dialogAtTop ? 'top' : 'bottom'}
        className={styles.dialog}
        data-position={step.target === undefined ? 'center' : dialogAtTop ? 'top' : 'bottom'}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
      >
        <div className={styles.portrait} ref={portraitRef}>
          <Ghost mood={mood} size={index === 0 || last ? 112 : 92} wand={index === 0 || last} />
        </div>
        <div className={styles.content}>
          <div className={styles.head}>
            <span className={styles.name}>Wisp</span>
            <h2 id="tour-title" className={styles.title}>
              {step.title}
            </h2>
            <button
              type="button"
              className={styles.end}
              onClick={() => {
                leave();
              }}
            >
              End tour
            </button>
          </div>
          <p className={styles.text} aria-live="polite">
            <span className={styles.srOnly}>{text}</span>
            <span aria-hidden="true">
              {text.slice(0, shown)}
              <span className={styles.rest}>{text.slice(shown)}</span>
            </span>
          </p>
          <div className={styles.foot}>
            <ol
              className={styles.dots}
              aria-label={`Step ${String(index + 1)} of ${String(TOUR_STEPS.length)}`}
            >
              {TOUR_STEPS.map((s, i) => (
                <li
                  key={s.title + String(i)}
                  data-state={i < index ? 'done' : i === index ? 'now' : 'next'}
                />
              ))}
            </ol>
            {index === 0 || last ? (
              <span className={styles.hint} />
            ) : practicing ? (
              <span className={styles.hint}>Waiting for your choice on the board</span>
            ) : (
              <span className={styles.hint}>
                <span className={styles.caret} aria-hidden="true">
                  ▸
                </span>
                Switch, blink or Enter
              </span>
            )}
            <div className={styles.buttons}>
              {index > 0 && (
                <button type="button" className={styles.secondary} onClick={back}>
                  Back
                </button>
              )}
              {index === 0 ? (
                <>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => {
                      leave();
                    }}
                  >
                    Not now
                  </button>
                  <button type="button" className={styles.primary} onClick={advance}>
                    Show me around
                  </button>
                </>
              ) : last ? (
                <>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => {
                      leave();
                    }}
                  >
                    Start talking
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => {
                      leave(onShowDemo);
                    }}
                  >
                    Show me
                  </button>
                </>
              ) : practicing ? (
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => {
                    setSkippedPractice(index);
                  }}
                >
                  Skip practice
                </button>
              ) : (
                <button type="button" className={styles.primary} onClick={advance}>
                  Next
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
