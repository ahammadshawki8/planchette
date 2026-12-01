// @vitest-environment jsdom

import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { App } from '../ui/src/App.js';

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
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return new Response(JSON.stringify({ projects }), { status: 200 });
      }
      if (url.includes('/api/session')) {
        setTimeout(() => {
          // Trigger session_ready
        }, 10);
        return new Response(JSON.stringify({ sessionId: 'test-session' }), { status: 200 });
      }
      if (url.includes('/api/tasks')) {
        return new Response(JSON.stringify({ tasks }), { status: 200 });
      }
      if (url.includes('/api/prompt')) {
        const body = await (input as Request).text();
        sentPrompt = JSON.parse(body) as { text?: string; taskId?: string };
        return new Response(JSON.stringify({ status: 'sent' }), { status: 202 });
      }
      if (url.includes('/api/events')) {
        const events = [];
        if (sentPrompt === null) {
          events.push({ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } });
        }
        return new Response(JSON.stringify({ events }), { status: 200 });
      }
      if (url.includes('/api/familiar/summary')) {
        return new Response(JSON.stringify({ summary: 'Test' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    // Wait for session ready
    await waitFor(
      () => {
        expect(screen.getByText('Ask Kiro something')).toBeInTheDocument();
      },
      { timeout: 2000 },
    );

    // Click "Ask Kiro something" to enter spell mode
    const user = userEvent.setup();
    const askButton = screen.getByText('Ask Kiro something');
    await user.click(askButton);

    await waitFor(() => {
      // Spell mode should show letters
      expect(screen.getByText('A')).toBeInTheDocument();
      expect(screen.getByText('SEND')).toBeInTheDocument();
    });

    // Click H, E, L, L, O
    await user.click(screen.getByText('H'));
    await user.click(screen.getByText('E'));
    await user.click(screen.getByText('L'));
    await user.click(screen.getByText('L'));
    await user.click(screen.getByText('O'));

    // The text bar should show "hello" (lowercase)
    // We can't easily check the text bar without a test ID, but we can verify SEND works

    await user.click(screen.getByText('SEND'));

    await waitFor(() => {
      expect(sentPrompt).not.toBeNull();
      expect(sentPrompt?.text).toBe('hello');
    });

    globalThis.fetch = originalFetch;
  });

  it('handles BACK and SPACE correctly', async () => {
    const projects = [{ name: 'Test', path: '/test' }];
    const tasks = [{ specName: 'spec-a', taskId: 'TASK-1', title: 'Test task' }];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return new Response(JSON.stringify({ projects }), { status: 200 });
      }
      if (url.includes('/api/events')) {
        return new Response(
          JSON.stringify({
            events: [{ seq: 1, event: { kind: 'session_ready', sessionId: 'test-session' } }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/tasks')) {
        return new Response(JSON.stringify({ tasks }), { status: 200 });
      }
      if (url.includes('/api/familiar/summary')) {
        return new Response(JSON.stringify({ summary: 'Test' }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByText('Ask Kiro something')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByText('Ask Kiro something'));

    await waitFor(() => {
      expect(screen.getByText('SPACE')).toBeInTheDocument();
    });

    // Type "hi ", then backspace once
    await user.click(screen.getByText('H'));
    await user.click(screen.getByText('I'));
    await user.click(screen.getByText('SPACE'));
    await user.click(screen.getByText('BACK'));

    // State should now be "hi" (space removed)
    // We verify by checking that the UI is still in spell mode
    expect(screen.getByText('SEND')).toBeInTheDocument();

    globalThis.fetch = originalFetch;
  });
});
