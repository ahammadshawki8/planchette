import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Header } from '../src/brand/Header.js';

describe('Header', () => {
  it('renders the tagline when firstSelectionDone is false', () => {
    render(
      <Header
        firstSelectionDone={false}
        onTourClick={vi.fn()}
        onSettingsClick={vi.fn()}
        activeBoard="spirit"
        onBoardChange={vi.fn()}
      />,
    );
    expect(screen.getByText('Where Every Blink')).toBeInTheDocument();
    expect(screen.getByText('Becomes a Conversation.')).toBeInTheDocument();
  });

  it('hides the tagline when firstSelectionDone is true', () => {
    render(
      <Header
        firstSelectionDone={true}
        onTourClick={vi.fn()}
        onSettingsClick={vi.fn()}
        activeBoard="spirit"
        onBoardChange={vi.fn()}
      />,
    );
    expect(screen.queryByText('Where Every Blink')).not.toBeInTheDocument();
    expect(screen.queryByText('Becomes a Conversation.')).not.toBeInTheDocument();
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
