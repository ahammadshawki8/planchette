// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Board } from '../ui/src/components/Board.js';
import type { Candidate } from '@planchette/core';

// Stub ResizeObserver if not available in jsdom
if (typeof ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

describe('Board highlight', () => {
  it('sets data-focus="in" on options in the highlighted group', () => {
    const candidates: Candidate[] = [
      { id: 'a', label: 'Option A', kind: 'control', score: 1.0 },
      { id: 'b', label: 'Option B', kind: 'control', score: 0.8 },
      { id: 'c', label: 'Option C', kind: 'control', score: 0.6 },
    ];

    const onSelect = vi.fn();

    render(<Board candidates={candidates} onSelect={onSelect} />);

    // After rendering, the chooser will start scanning and set data-focus attributes.
    // The first group should be highlighted initially.
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);

    // At least one button should have data-focus="in" (the highlighted group).
    const highlightedButtons = buttons.filter(
      (btn) => btn.getAttribute('data-focus') === 'in',
    );
    expect(highlightedButtons.length).toBeGreaterThan(0);

    // The rest should have data-focus="out".
    const dimButtons = buttons.filter((btn) => btn.getAttribute('data-focus') === 'out');
    expect(dimButtons.length).toBeGreaterThan(0);

    // Every button must have one of the two values.
    buttons.forEach((btn) => {
      const focus = btn.getAttribute('data-focus');
      expect(focus === 'in' || focus === 'out').toBe(true);
    });
  });

  it('renders empty state when no candidates', () => {
    const onSelect = vi.fn();
    render(<Board candidates={[]} onSelect={onSelect} />);
    expect(screen.getByText('No options yet')).toBeInTheDocument();
  });
});
