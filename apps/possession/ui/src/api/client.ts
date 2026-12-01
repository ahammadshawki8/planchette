// apps/possession/ui/src/api/client.ts

export interface Project {
  name: string;
  path: string;
}

export interface SessionResponse {
  sessionId: string;
}

export interface Task {
  specName: string;
  taskId: string;
  title: string;
}

export interface TasksResponse {
  tasks: Task[];
}

export interface EventEntry {
  seq: number;
  event: SessionEvent;
}

export interface EventsResponse {
  events: EventEntry[];
}

export type SessionEvent =
  | { kind: 'session_ready'; sessionId: string }
  | { kind: 'agent_message'; sessionId: string; text: string }
  | { kind: 'tool_call'; sessionId: string; toolCallId: string; title: string; status: string }
  | {
      kind: 'permission_request';
      sessionId: string;
      requestId: string;
      params: {
        sessionId: string;
        toolCall: { toolCallId: string; title: string; status: string };
        options: Array<{ optionId: string; name: string; kind: string }>;
      };
    }
  | { kind: 'turn_complete'; sessionId: string; stopReason: string }
  | { kind: 'error'; sessionId: string; error: string };

export type EventHandler = (event: SessionEvent) => void;

export class ApiClient {
  private readonly fetchFn: typeof fetch;

  constructor(ctx?: { fetch?: typeof fetch }) {
    // Call through a wrapper: a detached window.fetch throws "Illegal invocation" in browsers.
    const base = ctx?.fetch ?? globalThis.fetch.bind(globalThis);
    this.fetchFn = (input, init) => base(input, init);
  }

  async getProjects(): Promise<Project[]> {
    const res = await this.fetchFn('/api/projects');
    if (!res.ok) {
      throw new Error(`Failed to get projects: ${res.statusText}`);
    }
    const data = (await res.json()) as { projects: Project[] };
    return data.projects;
  }

  async createSession(projectPath: string): Promise<string> {
    const res = await this.fetchFn('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectPath }),
    });
    if (!res.ok) {
      throw new Error(`Failed to create session: ${res.statusText}`);
    }
    const data = (await res.json()) as SessionResponse;
    return data.sessionId;
  }

  async getTasks(): Promise<Task[]> {
    const res = await this.fetchFn('/api/tasks');
    if (!res.ok) {
      throw new Error(`Failed to get tasks: ${res.statusText}`);
    }
    const data = (await res.json()) as TasksResponse;
    return data.tasks;
  }

  async sendPrompt(textOrTaskId: { text: string } | { taskId: string }): Promise<void> {
    const res = await this.fetchFn('/api/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(textOrTaskId),
    });
    if (!res.ok) {
      throw new Error(`Failed to send prompt: ${res.statusText}`);
    }
  }

  async respondPermission(requestId: string, optionId: string): Promise<void> {
    const res = await this.fetchFn('/api/permission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, optionId }),
    });
    if (!res.ok) {
      throw new Error(`Failed to respond to permission: ${res.statusText}`);
    }
  }

  async cancel(): Promise<void> {
    const res = await this.fetchFn('/api/cancel', { method: 'POST' });
    if (!res.ok) {
      throw new Error(`Failed to cancel: ${res.statusText}`);
    }
  }

  /**
   * Subscribe to events using polling.
   * Calls handler for each event received.
   * Returns unsubscribe function.
   */
  subscribeEvents(handler: EventHandler): () => void {
    let running = true;
    let lastSeq = 0;

    const poll = async (): Promise<void> => {
      while (running) {
        try {
          const res = await this.fetchFn(`/api/events?since=${lastSeq}`);
          if (!res.ok) {
            console.error('Event polling failed:', res.statusText);
            await new Promise((resolve) => setTimeout(resolve, 2000));
            continue;
          }

          const data = (await res.json()) as EventsResponse;
          for (const entry of data.events) {
            handler(entry.event);
            lastSeq = Math.max(lastSeq, entry.seq);
          }

          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch (err) {
          console.error('Event polling error:', err);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    };

    poll().catch((err: Error) => {
      console.error('Poll loop error:', err);
    });

    return () => {
      running = false;
    };
  }

  async getFamiliarSummary(): Promise<string> {
    const res = await this.fetchFn('/api/familiar/summary');
    if (!res.ok) {
      throw new Error(`Failed to get familiar summary: ${res.statusText}`);
    }
    const data = (await res.json()) as { summary: string };
    return data.summary;
  }
}
