// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../ui/src/App.js';
import { Board } from '../ui/src/components/Board.js';
import type { Candidate, SignalAdapter } from '@planchette/core';
import type { Project } from '../ui/src/api/client.js';

if (typeof ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

function respond(data: unknown, status: number): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(data), { status }));
}

describe('Input toggle', () => {
  it('renders Keyboard and Camera blink toggle buttons', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: '' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Keyboard' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Camera blink' })).toBeInTheDocument();
    });

    globalThis.fetch = originalFetch;
  });

  it('switches between Keyboard and Camera modes on click', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: '' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    const user = userEvent.setup();
    // A camera adapter that works, so the toggle itself is what is tested.
    const quietCamera: SignalAdapter = {
      source: 'blink',
      start: () => Promise.resolve(),
      stop: () => undefined,
      onSample: () => undefined,
      onError: () => undefined,
    };
    render(<App ctx={{ fetch: globalThis.fetch }} createBlinkAdapter={() => quietCamera} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Keyboard' })).toBeInTheDocument();
    });

    const keyboardButton = screen.getByRole('button', { name: 'Keyboard' });
    const cameraButton = screen.getByRole('button', { name: 'Camera blink' });

    expect(keyboardButton).toHaveAttribute('aria-pressed', 'true');
    expect(cameraButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(cameraButton);

    expect(keyboardButton).toHaveAttribute('aria-pressed', 'false');
    expect(cameraButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(keyboardButton);

    expect(keyboardButton).toHaveAttribute('aria-pressed', 'true');
    expect(cameraButton).toHaveAttribute('aria-pressed', 'false');

    globalThis.fetch = originalFetch;
  });

  it('persists input mode to localStorage', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: '' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    localStorage.clear();
    const user = userEvent.setup();
    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Camera blink' })).toBeInTheDocument();
    });

    const cameraButton = screen.getByRole('button', { name: 'Camera blink' });
    await user.click(cameraButton);

    expect(localStorage.getItem('possession:v1:input')).toBe('camera');

    globalThis.fetch = originalFetch;
  });
});

describe('Adapter switching', () => {
  it('calls the createAdapter factory when Board mounts', () => {
    const candidates: Candidate[] = [{ id: 'a', label: 'Option A', kind: 'control', score: 1.0 }];

    let adapterCreated = false;
    const start = vi.fn(() => Promise.resolve());
    const fakeAdapter: SignalAdapter = {
      source: 'keyboard' as const,
      start,
      stop: vi.fn(),
      onSample: vi.fn(),
      onError: vi.fn(),
    };

    const createAdapter = vi.fn(() => {
      adapterCreated = true;
      return fakeAdapter;
    });

    const onSelect = vi.fn();
    render(<Board candidates={candidates} onSelect={onSelect} createAdapter={createAdapter} />);

    expect(adapterCreated).toBe(true);
    expect(createAdapter).toHaveBeenCalled();
    expect(start).toHaveBeenCalled();
  });

  it('falls back to the keyboard with a notice when the camera adapter fails', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];
    const fetchFake = (input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) return respond({ projects }, 200);
      if (url.includes('/api/familiar/summary')) return respond({ summary: '' }, 200);
      return respond({ error: 'not found' }, 404);
    };

    // The camera adapter fails as soon as it starts, like a denied camera permission.
    const errorHandlers: Array<(error: Error) => void> = [];
    const blink: SignalAdapter = {
      source: 'blink',
      start: () => {
        for (const handler of errorHandlers) handler(new Error('Camera not available'));
        return Promise.resolve();
      },
      stop: () => undefined,
      onSample: () => undefined,
      onError: (handler) => {
        errorHandlers.push(handler);
      },
    };

    localStorage.setItem('possession:v1:input', 'camera');
    render(<App ctx={{ fetch: fetchFake }} createBlinkAdapter={() => blink} />);

    await waitFor(() => {
      expect(
        screen.getAllByText('Camera not available. Using the keyboard switch.').length,
      ).toBeGreaterThan(0);
    });
    localStorage.removeItem('possession:v1:input');
  });
});
