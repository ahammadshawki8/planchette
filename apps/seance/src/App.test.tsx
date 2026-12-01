import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { App } from './App.js';

// jsdom lacks these browser APIs; the app must still render.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders the brand, the full board and the first-run setup', () => {
    render(<App />);
    expect(screen.getByText(/where every blink/i)).toBeInTheDocument();
    expect(screen.getByText(/becomes a conversation/i)).toBeInTheDocument();
    for (const letter of ['a', 'm', 'z']) {
      expect(
        screen.getByRole('button', { name: new RegExp(`^${letter}$`, 'i') }),
      ).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { name: /set up planchette/i })).toBeInTheDocument();
  });

  it('skipping setup hides the panel and remembers it', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /skip setup/i }));
    expect(screen.queryByRole('heading', { name: /set up planchette/i })).not.toBeInTheDocument();
    expect(localStorage.length).toBeGreaterThan(0);
  });

  it('clicking a letter writes it to the compose bar', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /skip setup/i }));
    fireEvent.click(screen.getByRole('button', { name: /^h$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^i$/i }));
    expect(screen.getByText(/^hi$/i)).toBeInTheDocument();
  });
});
