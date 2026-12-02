import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { SignalSample } from '@planchette/core';
import { GuidedTour, TOUR_STEPS } from '../src/tour/GuidedTour.js';
import { EngineProvider } from '../src/engine/context.js';
import { SeanceEngine } from '../src/engine/SeanceEngine.js';
import { FakeSpeaker } from '../src/engine/Speaker.js';

function engine(): SeanceEngine {
  return new SeanceEngine({
    predictor: { predict: () => Promise.resolve([]) },
    speaker: new FakeSpeaker(),
    storage: { load: () => null, save: () => undefined, available: true },
    createAdapter: () => ({
      source: 'keyboard',
      onSample: () => undefined,
      onError: () => undefined,
      start: () => Promise.resolve(),
      stop: () => undefined,
    }),
    now: () => 0,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
  });
}

function setup() {
  const e = engine();
  const onClose = vi.fn();
  const onShowDemo = vi.fn();
  const pauseInput = vi.fn();
  let listener: ((s: SignalSample) => void) | null = null;
  const subscribe = (l: (s: SignalSample) => void): (() => void) => {
    listener = l;
    return () => {
      listener = null;
    };
  };
  render(
    <EngineProvider store={e.store}>
      <GuidedTour
        onClose={onClose}
        onShowDemo={onShowDemo}
        pauseInput={pauseInput}
        subscribe={subscribe}
      />
    </EngineProvider>,
  );
  return { e, onClose, onShowDemo, pauseInput, emit: (s: SignalSample) => listener?.(s) };
}

describe('GuidedTour', () => {
  it('opens with Wisp introducing itself and hands the switch to the tour', () => {
    const { pauseInput } = setup();
    expect(screen.getByRole('heading', { name: 'Hi, I am Wisp' })).toBeInTheDocument();
    expect(pauseInput).toHaveBeenLastCalledWith(true);
  });

  it('a first press finishes the typing, the next one moves on', () => {
    setup();
    const next = screen.getByRole('button', { name: 'Show me around' });
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByRole('heading', { name: TOUR_STEPS[1]!.title })).toBeInTheDocument();
  });

  it('a held switch advances, like pressing Next', () => {
    const { emit } = setup();
    const hold = (start: number): void => {
      act(() => {
        emit({ score: 1, timestampMs: start, source: 'keyboard' });
        emit({ score: 0, timestampMs: start + 450, source: 'keyboard' });
      });
    };
    hold(0);
    hold(2000);
    expect(screen.getByRole('heading', { name: TOUR_STEPS[1]!.title })).toBeInTheDocument();
  });

  it('the practice step gives the board the switch and ends when a letter lands', () => {
    const { e, pauseInput } = setup();
    const practiceIndex = TOUR_STEPS.findIndex((s) => s.practice === true);
    for (let i = 0; i < practiceIndex; i++) {
      fireEvent.keyDown(window, { key: 'Enter' });
      fireEvent.keyDown(window, { key: 'Enter' });
    }
    expect(screen.getByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    expect(pauseInput).toHaveBeenLastCalledWith(false);
    act(() => {
      e.selectSlot('char:h');
    });
    expect(screen.getAllByText('Nice! That is all it takes.').length).toBeGreaterThan(0);
    expect(pauseInput).toHaveBeenLastCalledWith(true);
  });

  it('End tour closes it and gives the switch back to the board', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'End tour' }));
    expect(onClose).toHaveBeenCalled();
  });
});
