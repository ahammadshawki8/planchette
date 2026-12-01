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
    render(<App ctx={{ fetch: globalThis.fetch }} />);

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
    const candidates: Candidate[] = [
      { id: 'a', label: 'Option A', kind: 'control', score: 1.0 },
    ];

    let adapterCreated = false;
    const fakeAdapter: SignalAdapter = {
      source: 'keyboard' as const,
      start: vi.fn().mockResolvedValue(undefined),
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
    expect(fakeAdapter.start).toHaveBeenCalled();
  });

  it('shows fallback notice when BlinkAdapter calls onError', async () => {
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

    let errorHandler: ((error: Error) => void) | null = null;

    const mockBlinkAdapter = {
      source: 'blink' as const,
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
      onSample: vi.fn(),
      onError: vi.fn((handler) => {
        errorHandler = handler;
      }),
    };

    const originalBlinkAdapter = (await import('@planchette/core')).BlinkAdapter;

    const { BlinkAdapter: _, ...rest } = await import('@planchette/core');
    vi.doMock('@planchette/core', () => ({
      ...rest,
      BlinkAdapter: vi.fn(() => mockBlinkAdapter),
    }));

    localStorage.setItem('possession:v1:input', 'camera');

    const user = userEvent.setup();
    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Camera blink' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    if (errorHandler !== null) {
      errorHandler(new Error('Camera not available'));
    }

    await waitFor(() => {
      expect(
        screen.getByText('Camera not available. Using the keyboard switch.'),
      ).toBeInTheDocument();
    });

    const keyboardButton = screen.getByRole('button', { name: 'Keyboard' });
    expect(keyboardButton).toHaveAttribute('aria-pressed', 'true');

    globalThis.fetch = originalFetch;
    vi.doUnmock('@planchette/core');
  });
});

describe('Spec headings', () => {
  it('renders spec names as h2 headings, not as buttons', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];
    const tasks = [
      { specName: 'feature-spec', taskId: 'TASK-1', title: 'First task' },
      { specName: 'feature-spec', taskId: 'TASK-2', title: 'Second task' },
      { specName: 'bugfix-spec', taskId: 'TASK-3', title: 'Third task' },
    ];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/session')) {
        return respond({ sessionId: 'test-session' }, 200);
      }
      if (url.includes('/api/tasks')) {
        return respond({ tasks }, 200);
      }
      if (url.includes('/api/events')) {
        return new Response(
          JSON.stringify({
            events: [{ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: '' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'feature-spec' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'bugfix-spec' })).toBeInTheDocument();
      },
      { timeout: 2000 },
    );

    const featureHeading = screen.getByRole('heading', { name: 'feature-spec' });
    expect(featureHeading.tagName).toBe('H2');

    const allButtons = screen.getAllByRole('button');
    const headingButtons = allButtons.filter(
      (btn) =>
        btn.textContent === 'feature-spec:' ||
        btn.textContent === 'feature-spec' ||
        btn.textContent === 'bugfix-spec:' ||
        btn.textContent === 'bugfix-spec',
    );
    expect(headingButtons.length).toBe(0);

    globalThis.fetch = originalFetch;
  });

  it('only scans tasks, not spec headings', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];
    const tasks = [
      { specName: 'spec-a', taskId: 'TASK-A-1', title: 'Task A1' },
      { specName: 'spec-b', taskId: 'TASK-B-1', title: 'Task B1' },
    ];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/session')) {
        return respond({ sessionId: 'test-session' }, 200);
      }
      if (url.includes('/api/tasks')) {
        return respond({ tasks }, 200);
      }
      if (url.includes('/api/events')) {
        return new Response(
          JSON.stringify({
            events: [{ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: '' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'spec-a' })).toBeInTheDocument();
    });

    const taskButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.textContent?.includes('TASK-'));
    expect(taskButtons.length).toBeGreaterThan(0);

    taskButtons.forEach((btn) => {
      const dataFocus = btn.getAttribute('data-focus');
      expect(dataFocus === 'in' || dataFocus === 'out').toBe(true);
    });

    globalThis.fetch = originalFetch;
  });
});
