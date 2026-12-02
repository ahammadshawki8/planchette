import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Header } from '../src/brand/Header.js';

describe('Header', () => {
  it('keeps the header to the brand, the board switcher and the actions (no tagline)', () => {
    render(
      <Header
        firstSelectionDone={false}
        onTourClick={vi.fn()}
        onSettingsClick={vi.fn()}
        activeBoard="spirit"
        onBoardChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Planchette' })).toBeInTheDocument();
    expect(screen.queryByText('Where Every Blink')).not.toBeInTheDocument();
  });

  it('renders Tour and Settings buttons with accessible names', () => {
    render(
      <Header
        firstSelectionDone={false}
        onTourClick={vi.fn()}
        onSettingsClick={vi.fn()}
        activeBoard="spirit"
        onBoardChange={vi.fn()}
      />,
    );
    const tourButtons = screen.getAllByRole('button', { name: 'Tour' });
    expect(tourButtons).toHaveLength(1);
    const settingsButtons = screen.getAllByRole('button', { name: 'Settings' });
    expect(settingsButtons).toHaveLength(1);
  });
});
