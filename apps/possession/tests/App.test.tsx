// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from '../ui/src/App.js';
import type { Project, Task, SessionEvent } from '../ui/src/api/client.js';

// Stub ResizeObserver
if (typeof ResizeObserver === 'undefined') {
  global.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

class FakeApiClient {
  private eventHandler: ((event: SessionEvent) => void) | null = null;

  constructor(public projects: Project[], public tasks: Task[]) {}

  async getProjects(): Promise<Project[]> {
    return this.projects;
  }

  async createSession(_path: string): Promise<string> {
    const sessionId = 'test-session-1';
    setTimeout(() => {
      this.eventHandler?.({ kind: 'session_ready', sessionId });
    }, 10);
    return sessionId;
  }

  async getTasks(): Promise<Task[]> {
    return this.tasks;
  }

  async sendPrompt(_prompt: { text?: string; taskId?: string }): Promise<void> {}

  async respondPermission(_requestId: string, _optionId: string): Promise<void> {}

  async cancel(): Promise<void> {}

  subscribeEvents(handler: (event: SessionEvent) => void): () => void {
    this.eventHandler = handler;
    return () => {
      this.eventHandler = null;
    };
  }

  async getFamiliarSummary(): Promise<string> {
    return 'No communication history imported yet.';
  }
}

describe('App phase rendering', () => {
  let mockFetch: Mock;

  beforeEach(() => {
    mockFetch = vi.fn();
  });

  it('renders project list in NoSession phase', async () => {
    const projects: Project[] = [
      { name: 'Project A', path: '/path/to/a' },
      { name: 'Project B', path: '/path/to/b' },
    ];

    const fake = new FakeApiClient(projects, []);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return new Response(JSON.stringify({ projects }), { status: 200 });
      }
      if (url.includes('/api/familiar/summary')) {
        return new Response(JSON.stringify({ summary: 'Test summary' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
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
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return new Response(JSON.stringify({ projects }), { status: 200 });
      }
      if (url.includes('/api/session')) {
        return new Response(JSON.stringify({ sessionId: 'test-session' }), { status: 200 });
      }
      if (url.includes('/api/tasks')) {
        return new Response(JSON.stringify({ tasks }), { status: 200 });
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
        return new Response(JSON.stringify({ summary: 'Test summary' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    };

    render(<App ctx={{ fetch: globalThis.fetch }} />);

    // Wait for session_ready event and task rendering
    await waitFor(
      () => {
        expect(screen.getByText('spec-a:')).toBeInTheDocument();
        expect(screen.getByText('spec-b:')).toBeInTheDocument();
      },
      { timeout: 2000 },
    );

    globalThis.fetch = originalFetch;
  });

  it('renders permission options with YES, NO, ALWAYS', async () => {
    const projects: Project[] = [{ name: 'Test', path: '/test' }];
    const tasks: Task[] = [];

    const originalFetch = globalThis.fetch;
    let eventSeq = 0;

    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/projects')) {
        return new Response(JSON.stringify({ projects }), { status: 200 });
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
        return new Response(JSON.stringify({ events: [] }), { status: 200 });
      }
      if (url.includes('/api/familiar/summary')) {
        return new Response(JSON.stringify({ summary: 'Test' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    };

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
