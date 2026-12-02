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
  // These tests start as a returning visitor; the first-visit tour has its own test below.
  localStorage.setItem('planchette:v1:tourSeen', '1');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('a first visit starts with the tour by Wisp, and setup follows it', async () => {
    localStorage.clear();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Hi, I am Wisp' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /set up planchette/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    // Wisp flies back to its seat first, then setup appears.
    expect(
      await screen.findByRole('heading', { name: /set up planchette/i }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(localStorage.getItem('planchette:v1:tourSeen')).toBe('1');
  });

  it('renders the brand, the full board and the first-run setup', () => {
    render(<App />);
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
