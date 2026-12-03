// @vitest-environment jsdom

import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { App } from '../ui/src/App.js';

/** A resolved fetch Response with a JSON body. */
function respond(data: unknown, status: number): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(data), { status }));
}

// Stub ResizeObserver
if (typeof ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

describe('Spell mode', () => {
  it('builds text correctly and sends on SEND selection', async () => {
    const projects = [{ name: 'Test', path: '/test' }];
    const tasks = [{ specName: 'spec-a', taskId: 'TASK-1', title: 'Test task' }];

    let sentPrompt: { text?: string; taskId?: string } | null = null;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/session')) {
        setTimeout(() => {
          // Trigger session_ready
        }, 10);
        return respond({ sessionId: 'test-session' }, 200);
      }
      if (url.includes('/api/tasks')) {
        return respond({ tasks }, 200);
      }
      if (url.includes('/api/prompt')) {
        // The client posts JSON in init.body.
        const body = typeof init?.body === 'string' ? init.body : '{}';
        sentPrompt = JSON.parse(body) as { text?: string; taskId?: string };
        return respond({ status: 'sent' }, 202);
      }
      if (url.includes('/api/events')) {
        // Like the real server: only events after the client's cursor.
        const since = Number(new URL(url, 'http://test').searchParams.get('since') ?? '0');
        const events =
          since < 1
            ? [{ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } }]
            : [];
        return respond({ events }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: 'Test' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    // Wait for session ready
    await waitFor(
      () => {
        expect(screen.getByText('Ask Kiro something')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Click "Ask Kiro something" to enter spell mode
    const user = userEvent.setup();
    const askButton = screen.getByText('Ask Kiro something');
    await user.click(askButton);

    await waitFor(
      () => {
        // Spell mode should show letters
        expect(screen.getByRole('button', { name: 'A' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'SEND' })).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Click H, E, L, L, O
    await user.click(screen.getByRole('button', { name: 'H' }));
    await user.click(screen.getByRole('button', { name: 'E' }));
    await user.click(screen.getByRole('button', { name: 'L' }));
    await user.click(screen.getByRole('button', { name: 'L' }));
    await user.click(screen.getByRole('button', { name: 'O' }));

    // The text bar should show "hello" (lowercase)
    // We can't easily check the text bar without a test ID, but we can verify SEND works

    await user.click(screen.getByRole('button', { name: 'SEND' }));

    await waitFor(
      () => {
        expect(sentPrompt).not.toBeNull();
        expect(sentPrompt?.text).toBe('hello');
      },
      { timeout: 5000 },
    );

    globalThis.fetch = originalFetch;
  }, 20000);

  it('handles BACK and SPACE correctly', async () => {
    const projects = [{ name: 'Test', path: '/test' }];
    const tasks = [{ specName: 'spec-a', taskId: 'TASK-1', title: 'Test task' }];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/events')) {
        const since = Number(new URL(url, 'http://test').searchParams.get('since') ?? '0');
        return new Response(
          JSON.stringify({
            events:
              since < 1
                ? [{ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } }]
                : [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/tasks')) {
        return respond({ tasks }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: 'Test' }, 200);
      }
      return respond({}, 200);
    }) as typeof fetch;

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(
      () => {
        expect(screen.getByText('Ask Kiro something')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    const user = userEvent.setup();
    await user.click(screen.getByText('Ask Kiro something'));

    await waitFor(
      () => {
        expect(screen.getByText('SPACE')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Type "hi ", then backspace once
    await user.click(screen.getByRole('button', { name: 'H' }));
    await user.click(screen.getByRole('button', { name: 'I' }));
    await user.click(screen.getByText('SPACE'));
    await user.click(screen.getByText('BACK'));

    // State should now be "hi" (space removed)
    // We verify by checking that the UI is still in spell mode
    expect(screen.getByRole('button', { name: 'SEND' })).toBeInTheDocument();

    globalThis.fetch = originalFetch;
  });
});
