// apps/possession/ui/src/components/Board.tsx

import { useEffect, useRef, useState, type JSX } from 'react';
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
}

const CONFIG: ChooserConfig = {
  k: 2,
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
}: BoardProps): JSX.Element {
  const [chooser, setChooser] = useState<ChooserState>(EMPTY);
  // The switch and the timer call back outside React; they read the latest values from refs.
  const chooserRef = useRef<ChooserState>(EMPTY);
  const onSelectRef = useRef(onSelect);
  const timerRef = useRef<TimerDriver | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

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
    adapter.onError((err) => {
      console.error('Switch adapter error:', err.message);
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

  return (
    <div className={styles.board} role="group" aria-label="Options">
      {candidates.map((candidate) => (
        <button
          key={candidate.id}
          type="button"
          className={`${styles.candidateButton} ${inFocus.has(candidate.id) ? styles.highlighted : ''}`}
          data-focus={inFocus.has(candidate.id) ? 'in' : 'out'}
          onClick={() => {
            onSelect(candidate);
          }}
        >
          {candidate.label}
        </button>
      ))}
    </div>
  );
}
