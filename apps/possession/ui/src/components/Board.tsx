// apps/possession/ui/src/components/Board.tsx

import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAdapter,
  SignalProcessor,
  partition,
  transition,
  TimerDriver,
  type Candidate,
  type ChooserState,
  type ChooserConfig,
  type IntentEvent,
} from '@planchette/core';
import styles from './Board.module.css';

export interface BoardProps {
  candidates: Candidate[];
  onSelect: (candidate: Candidate) => void;
}

export function Board({ candidates, onSelect }: BoardProps): JSX.Element {
  const [chooserState, setChooserState] = useState<ChooserState | null>(null);
  const adapterRef = useRef<KeyboardAdapter | null>(null);
  const processorRef = useRef<SignalProcessor | null>(null);
  const timerDriverRef = useRef<TimerDriver | null>(null);

  useEffect(() => {
    const adapter = new KeyboardAdapter(' ');
    const processor = new SignalProcessor({
      threshold: 0.5,
      minHoldMs: 100,
      longHoldMs: 1000,
      refractoryMs: 200,
    });

    adapterRef.current = adapter;
    processorRef.current = processor;

    adapter.onSample((sample) => {
      processor.addSample(sample);
    });

    adapter.onError((err) => {
      console.error('Keyboard adapter error:', err);
    });

    processor.onIntent((intent) => {
      handleIntent(intent);
    });

    adapter.start().catch((err: Error) => {
      console.error('Failed to start keyboard adapter:', err);
    });

    return () => {
      timerDriverRef.current?.stop();
      adapter.stop();
    };
  }, []);

  useEffect(() => {
    if (candidates.length === 0) {
      setChooserState(null);
      timerDriverRef.current?.stop();
      return;
    }

    const config: ChooserConfig = {
      k: 2,
      dwellMs: 1200,
      minDwellMs: 800,
      maxDwellMs: 2400,
      dwellDecayMs: 50,
      missedCycleBoostMs: 200,
      controlFloorScore: 0.05,
      reducedMotion: false,
    };

    const groups = partition(candidates, config.k, config.controlFloorScore);
    const initialState: ChooserState = {
      phase: 'scanning',
      groups,
      highlightedGroupIndex: 0,
      dwellMs: config.dwellMs,
      missedCycles: 0,
      history: [],
      chosen: null,
    };

    setChooserState(initialState);

    const driver = new TimerDriver(config.dwellMs, () => {
      setChooserState((prev) => {
        if (prev === null) {
          return null;
        }
        const output = transition(prev, { kind: 'DWELL_TICK' }, config);
        return output.kind === 'STATE_CHANGED' ? output.state : prev;
      });
    });

    timerDriverRef.current = driver;
    driver.start();

    return () => {
      driver.stop();
    };
  }, [candidates]);

  const handleIntent = (intent: IntentEvent): void => {
    if (chooserState === null) {
      return;
    }

    const config: ChooserConfig = {
      k: 2,
      dwellMs: 1200,
      minDwellMs: 800,
      maxDwellMs: 2400,
      dwellDecayMs: 50,
      missedCycleBoostMs: 200,
      controlFloorScore: 0.05,
      reducedMotion: false,
    };

    if (intent.kind === 'SELECT') {
      const output = transition(chooserState, { kind: 'SELECT', confirmedIntentional: true }, config);

      if (output.kind === 'CHOSEN' && output.candidate !== null) {
        onSelect(output.candidate);
        setChooserState(null);
        timerDriverRef.current?.stop();
      } else if (output.kind === 'STATE_CHANGED') {
        setChooserState(output.state);
        timerDriverRef.current?.restart(output.state.dwellMs);
      }
    } else if (intent.kind === 'UNDO') {
      const output = transition(chooserState, { kind: 'UNDO' }, config);
      if (output.kind === 'STATE_CHANGED') {
        setChooserState(output.state);
      }
    }
  };

  if (chooserState === null || candidates.length === 0) {
    return (
      <div className={styles.board}>
        <p className={styles.empty}>No options available</p>
      </div>
    );
  }

  const highlightedGroup =
    chooserState.highlightedGroupIndex >= 0 &&
    chooserState.highlightedGroupIndex < chooserState.groups.length
      ? chooserState.groups[chooserState.highlightedGroupIndex]
      : null;

  return (
    <div className={styles.board}>
      {chooserState.groups.map((group, groupIndex) => {
        const isHighlighted = groupIndex === chooserState.highlightedGroupIndex;
        return (
          <div
            key={groupIndex}
            className={`${styles.group} ${isHighlighted ? styles.highlighted : ''}`}
          >
            {group.candidates.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                className={styles.candidateButton}
                onClick={() => onSelect(candidate)}
              >
                {candidate.label}
              </button>
            ))}
          </div>
        );
      })}
      {highlightedGroup !== null && (
        <div className={styles.planchette} aria-hidden="true">
          <span>→</span>
        </div>
      )}
    </div>
  );
}
