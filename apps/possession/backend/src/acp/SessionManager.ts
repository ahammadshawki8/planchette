// apps/possession/backend/src/acp/SessionManager.ts

import type { AcpClient } from './AcpClient.js';
import type {
  InitializeParams,
  SessionNewParams,
  SessionNewResult,
  SessionPromptParams,
  SessionPromptResult,
  SessionCancelParams,
  SessionUpdateParams,
  SessionRequestPermissionParams,
  SessionRequestPermissionResult,
} from './types.js';

interface Session {
  sessionId: string;
  projectPath: string;
  promptQueue: Array<{
    text: string;
    resolve: (result: unknown) => void;
    reject: (error: Error) => void;
  }>;
  processing: boolean;
}

type EventHandler = (event: SessionEvent) => void;

export type SessionEvent =
  | { kind: 'session_ready'; sessionId: string }
  | { kind: 'agent_message'; sessionId: string; text: string }
  | { kind: 'tool_call'; sessionId: string; toolCallId: string; title: string; status: string }
  | {
      kind: 'permission_request';
      sessionId: string;
      requestId: string;
      params: SessionRequestPermissionParams;
    }
  | { kind: 'turn_complete'; sessionId: string; stopReason: string }
  | { kind: 'error'; sessionId: string; error: string };

export class SessionManager {
  private sessions = new Map<string, Session>();
  private eventHandlers: EventHandler[] = [];
  private initialized = false;
  private textChunks = new Map<string, string[]>();
  private pendingPermissions = new Map<
    string,
    {
      params: SessionRequestPermissionParams;
      respond: (result: unknown) => void;
      respondError: (code: number, message: string) => void;
    }
  >();

  constructor(
    private readonly client: AcpClient,
    private readonly appVersion: string,
  ) {
    this.client.onNotification('session/update', (params) => {
      this.handleSessionUpdate(params as SessionUpdateParams);
    });

    this.client.onAgentRequest((method, params, respond, respondError) => {
      if (method === 'session/request_permission') {
        this.handlePermissionRequest(
          params as SessionRequestPermissionParams,
          respond,
          respondError,
        );
      } else {
        respondError(-32601, 'Method not found');
      }
    });

    this.client.onCrash((error) => {
      this.emit({
        kind: 'error',
        sessionId: '',
        error: error.message,
      });
      this.initialized = false;
    });
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    const params: InitializeParams = {
      protocolVersion: 1,
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
      },
      clientInfo: {
        name: 'possession',
        version: this.appVersion,
      },
    };

    await this.client.request('initialize', params);
    this.initialized = true;
  }

  async getOrCreateSession(projectPath: string): Promise<string> {
    await this.ensureInitialized();

    const existing = this.sessions.get(projectPath);
    if (existing !== undefined) {
      return existing.sessionId;
    }

    const params: SessionNewParams = {
      cwd: projectPath,
      mcpServers: [],
    };

    const result = (await this.client.request('session/new', params)) as SessionNewResult;

    const session: Session = {
      sessionId: result.sessionId,
      projectPath,
      promptQueue: [],
      processing: false,
    };

    this.sessions.set(projectPath, session);
    this.textChunks.set(result.sessionId, []);

    this.emit({ kind: 'session_ready', sessionId: result.sessionId });

    return result.sessionId;
  }

  sendPrompt(sessionId: string, text: string): Promise<unknown> {
    const session = this.findSessionById(sessionId);
    if (session === undefined) {
      return Promise.reject(new Error(`Session ${sessionId} not found`));
    }

    return new Promise<unknown>((resolve, reject) => {
      session.promptQueue.push({ text, resolve, reject });
      void this.processQueue(session);
    });
  }

  /** session/cancel is a notification in ACP: there is no response to wait for. */
  cancel(sessionId: string): void {
    const params: SessionCancelParams = { sessionId };
    this.client.notify('session/cancel', params);
  }

  respondToPermission(requestId: string, optionId: string): void {
    const pending = this.pendingPermissions.get(requestId);
    if (pending === undefined) {
      throw new Error(`Permission request ${requestId} not found`);
    }

    const result: SessionRequestPermissionResult = {
      outcome: { outcome: 'selected', optionId },
    };

    pending.respond(result);
    this.pendingPermissions.delete(requestId);
  }

  onEvent(handler: EventHandler): void {
    this.eventHandlers.push(handler);
  }

  private async processQueue(session: Session): Promise<void> {
    if (session.processing || session.promptQueue.length === 0) {
      return;
    }

    session.processing = true;
    const item = session.promptQueue.shift();

    if (item === undefined) {
      session.processing = false;
      return;
    }

    try {
      // Try with 'prompt' first, fallback to 'content' if rejected
      let params: SessionPromptParams = {
        sessionId: session.sessionId,
        prompt: [{ type: 'text', text: item.text }],
      };

      let result: SessionPromptResult;
      try {
        result = (await this.client.request('session/prompt', params)) as SessionPromptResult;
      } catch {
        // Retry with 'content' field
        params = {
          sessionId: session.sessionId,
          content: [{ type: 'text', text: item.text }],
        };
        result = (await this.client.request('session/prompt', params)) as SessionPromptResult;
      }

      this.emit({
        kind: 'turn_complete',
        sessionId: session.sessionId,
        stopReason: result.stopReason,
      });

      item.resolve(result);
    } catch (error) {
      item.reject(error as Error);
      this.emit({
        kind: 'error',
        sessionId: session.sessionId,
        error: (error as Error).message,
      });
    } finally {
      session.processing = false;
      void this.processQueue(session);
    }
  }

  private findSessionById(sessionId: string): Session | undefined {
    for (const session of this.sessions.values()) {
      if (session.sessionId === sessionId) {
        return session;
      }
    }
    return undefined;
  }

  private handleSessionUpdate(params: SessionUpdateParams): void {
    const { sessionId, update } = params;

    if (update.sessionUpdate === 'agent_message_chunk') {
      const chunks = this.textChunks.get(sessionId) ?? [];
      if (update.content?.type === 'text' && update.content.text !== undefined) {
        chunks.push(update.content.text);
        this.textChunks.set(sessionId, chunks);

        // Emit merged text
        const mergedText = chunks.join('');
        this.emit({ kind: 'agent_message', sessionId, text: mergedText });
      }
    } else if (update.sessionUpdate === 'tool_call') {
      this.emit({
        kind: 'tool_call',
        sessionId,
        toolCallId: update.toolCallId ?? '',
        title: (update as { title?: string }).title ?? '',
        status: (update as { status?: string }).status ?? '',
      });
    }
  }

  private handlePermissionRequest(
    params: SessionRequestPermissionParams,
    respond: (result: unknown) => void,
    respondError: (code: number, message: string) => void,
  ): void {
    const requestId = `perm_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    this.pendingPermissions.set(requestId, { params, respond, respondError });

    this.emit({
      kind: 'permission_request',
      sessionId: params.sessionId,
      requestId,
      params,
    });
  }

  private emit(event: SessionEvent): void {
    for (const handler of this.eventHandlers) {
      handler(event);
    }
  }
}
