// @vitest-environment jsdom

import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from '../ui/src/App.js';
import type { Project, Task } from '../ui/src/api/client.js';

// Stub ResizeObserver
if (typeof ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

/** A resolved fetch Response with a JSON body. */
function respond(data: unknown, status: number): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(data), { status }));
}

describe('App phase rendering', () => {
  it('renders project list in NoSession phase', async () => {
    const projects: Project[] = [
      { name: 'Project A', path: '/path/to/a' },
      { name: 'Project B', path: '/path/to/b' },
    ];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: 'Test summary' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(() => {
      expect(screen.getByText('Project A')).toBeInTheDocument();
      expect(screen.getByText('Project B')).toBeInTheDocument();
    });

    globalThis.fetch = originalFetch;
  });

  it('renders tasks grouped by spec in SessionIdle phase', async () => {
    const projects: Project[] = [{ name: 'Test Project', path: '/test' }];
    const tasks: Task[] = [
      { specName: 'spec-a', taskId: 'TASK-A-1', title: 'First task' },
      { specName: 'spec-a', taskId: 'TASK-A-2', title: 'Second task' },
      { specName: 'spec-b', taskId: 'TASK-B-1', title: 'Third task' },
    ];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, _init?: RequestInit) => {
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
        return respond({ summary: 'Test summary' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    }) as typeof fetch;

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    // Wait for session_ready event and task rendering
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'spec-a' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'spec-b' })).toBeInTheDocument();
      },
      { timeout: 2000 },
    );

    globalThis.fetch = originalFetch;
  });

  it('renders permission options with YES, NO, ALWAYS', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];

    const originalFetch = globalThis.fetch;
    let eventSeq = 0;

    globalThis.fetch = ((input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return respond({ projects }, 200);
      }
      if (url.includes('/api/events')) {
        eventSeq++;
        if (eventSeq === 2) {
          return new Response(
            JSON.stringify({
              events: [
                {
                  seq: 2,
                  event: {
                    kind: 'permission_request',
                    sessionId: 'test-session',
                    requestId: 'req-1',
                    params: {
                      sessionId: 'test-session',
                      toolCall: { toolCallId: 'tool-1', title: 'Read file', status: 'pending' },
                      options: [
                        { optionId: 'allow_once', name: 'YES', kind: 'allow_once' },
                        { optionId: 'reject_once', name: 'NO', kind: 'reject_once' },
                        { optionId: 'allow_always', name: 'ALWAYS', kind: 'allow_always' },
                      ],
                    },
                  },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return respond({ events: [] }, 200);
      }
      if (url.includes('/api/familiar/summary')) {
        return respond({ summary: 'Test' }, 200);
      }
      return respond({ error: 'not found' }, 404);
    }) as typeof fetch;

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    await waitFor(
      () => {
        expect(screen.getByText('YES')).toBeInTheDocument();
        expect(screen.getByText('NO')).toBeInTheDocument();
        expect(screen.getByText('ALWAYS')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    globalThis.fetch = originalFetch;
  });
});
