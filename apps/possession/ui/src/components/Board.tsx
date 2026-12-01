// apps/possession/ui/src/components/Board.tsx

import { useEffect, useRef, useState, type CSSProperties, type JSX } from 'react';
import {
  KeyboardAdapter,
  SignalProcessor,
  TimerDriver,
  transition,
  type Candidate,
  type ChooserConfig,
  type ChooserEvent,
  type ChooserState,
  type SignalAdapter,
} from '@planchette/core';
import styles from './Board.module.css';

export interface BoardProps {
  candidates: Candidate[];
  onSelect: (candidate: Candidate) => void;
  /** Injected for tests; defaults to a Space-key switch. */
  createAdapter?: () => SignalAdapter;
  /** Optional spec groups for SessionIdle rendering with headings */
  specGroups?:
    Array<{ specName: string; tasks: Array<{ taskId: string; title: string }> }> | undefined;
  /** Called when the switch adapter fails (for example the camera is unavailable). */
  onAdapterError?: (error: Error) => void;
}

const CONFIG: ChooserConfig = {
  k: 3,
  dwellMs: 1200,
  minDwellMs: 800,
  maxDwellMs: 2400,
  dwellDecayMs: 50,
  missedCycleBoostMs: 200,
  controlFloorScore: 0.02,
  reducedMotion: false,
};

const EMPTY: ChooserState = {
  phase: 'scanning',
  groups: [],
  highlightedGroupIndex: 0,
  dwellMs: CONFIG.dwellMs,
  missedCycles: 0,
  history: [],
  chosen: null,
};

const defaultAdapter = (): SignalAdapter => new KeyboardAdapter({ triggerKey: ' ' });

/**
 * One-switch board over the current options, using the same core chooser as Seance: scanning by
 * group, a held switch selects (SELECT), a long hold undoes (UNDO). Every option is also a button.
 */
export function Board({
  candidates,
  onSelect,
  createAdapter = defaultAdapter,
  specGroups,
  onAdapterError,
}: BoardProps): JSX.Element {
  const [chooser, setChooser] = useState<ChooserState>(EMPTY);
  // The switch and the timer call back outside React; they read the latest values from refs.
  const chooserRef = useRef<ChooserState>(EMPTY);
  const onSelectRef = useRef(onSelect);
  const timerRef = useRef<TimerDriver | null>(null);

  const onAdapterErrorRef = useRef(onAdapterError);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onAdapterErrorRef.current = onAdapterError;
  }, [onSelect, onAdapterError]);

  const dispatchRef = useRef((event: ChooserEvent): void => {
    const output = transition(chooserRef.current, event, CONFIG);
    chooserRef.current = output.state;
    setChooser(output.state);
    if (output.kind === 'CHOSEN') onSelectRef.current(output.candidate);
    if (event.kind !== 'DWELL_TICK') timerRef.current?.reset();
  });

  // New options: rescan them from the top.
  useEffect(() => {
    dispatchRef.current({ kind: 'RESET', candidates });
  }, [candidates]);

  // The dwell timer and the switch live as long as the board.
  useEffect(() => {
    const dispatch = dispatchRef.current;
    const timer = new TimerDriver(
      (event) => {
        // A chosen option waits for the next options; ticks only move a scanning highlight.
        if (chooserRef.current.phase === 'undo_window' || chooserRef.current.groups.length > 0) {
          const output = transition(chooserRef.current, event, CONFIG);
          chooserRef.current = output.state;
          setChooser(output.state);
        }
      },
      () => chooserRef.current.dwellMs,
    );
    timerRef.current = timer;
    timer.start();

    const adapter = createAdapter();
    const processor = new SignalProcessor();
    adapter.onSample((sample) => {
      const intent = processor.processSample(sample, performance.now());
      if (intent?.kind === 'SELECT') dispatch({ kind: 'SELECT', confirmedIntentional: true });
      if (intent?.kind === 'UNDO') dispatch({ kind: 'UNDO' });
    });
    // Adapters keep a single error handler, so Board owns it and forwards errors.
    adapter.onError((err) => {
      console.error('Switch adapter error:', err.message);
      onAdapterErrorRef.current?.(err);
    });
    void adapter.start();

    return () => {
      timer.stop();
      timerRef.current = null;
      adapter.stop();
    };
  }, [createAdapter]);

  if (candidates.length === 0) {
    return (
      <div className={styles.board}>
        <p className={styles.empty}>No options yet</p>
      </div>
    );
  }

  const highlighted = chooser.groups[chooser.highlightedGroupIndex];
  const inFocus = new Set(highlighted?.candidates.map((c) => c.id) ?? []);

  const option = (candidate: Candidate, index = 0): JSX.Element => (
    <button
      key={candidate.id}
      type="button"
      className={styles.option}
      data-key={candidate.label.length === 1 ? 'true' : undefined}
      data-focus={inFocus.has(candidate.id) ? 'in' : 'out'}
      style={{ '--i': String(index) } as CSSProperties}
      onClick={() => {
        onSelect(candidate);
      }}
    >
      <span className={styles.label}>{candidate.label}</span>
    </button>
  );

  if (specGroups !== undefined && specGroups.length > 0) {
    const actions = candidates.filter((c) => c.id === 'ask_something' || c.id === 'cancel_turn');
    return (
      <div className={styles.board} role="group" aria-label="Options">
        {specGroups.map((group) => (
          <section key={group.specName} className={styles.spec}>
            <h2 className={styles.specName}>{group.specName}</h2>
            <div className={styles.list}>
              {group.tasks.map((task, i) => {
                const candidate = candidates.find((c) => c.id === `task_${task.taskId}`);
                return candidate === undefined ? null : option(candidate, i);
              })}
            </div>
          </section>
        ))}
        {actions.length > 0 && <div className={styles.tiles}>{actions.map(option)}</div>}
      </div>
    );
  }

  // Single letters form a keyboard; everything else is a row of tiles.
  const keys = candidates.filter((c) => c.label.length === 1);
  const tiles = candidates.filter((c) => c.label.length !== 1);

  return (
    <div className={styles.board} role="group" aria-label="Options">
      {keys.length > 0 && <div className={styles.keys}>{keys.map(option)}</div>}
      {tiles.length > 0 && <div className={styles.tiles}>{tiles.map(option)}</div>}
    </div>
  );
}
