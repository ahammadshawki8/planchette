// apps/possession/backend/src/acp/AcpClient.ts

import { spawn } from 'node:child_process';
import type { JsonRpcRequest, JsonRpcResponse, JsonRpcNotification } from './types.js';

/** The part of a child process the client uses; injectable so tests need no real kiro-cli. */
export interface AcpProcess {
  stdin: { write(chunk: string, encoding: 'utf-8'): unknown } | null;
  stdout: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null;
  stderr: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null;
  on(event: 'error', listener: (err: Error) => void): unknown;
  on(event: 'exit', listener: (code: number | null) => void): unknown;
  kill(): unknown;
}

export type SpawnAcp = (cliPath: string, args: string[]) => AcpProcess;

const defaultSpawn: SpawnAcp = (cliPath, args) =>
  spawn(cliPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });

type RequestResolver = (result: unknown) => void;
type RequestRejecter = (error: Error) => void;

interface PendingRequest {
  resolve: RequestResolver;
  reject: RequestRejecter;
  timer: NodeJS.Timeout | undefined;
}

type NotificationHandler = (params: unknown) => void;
type AgentRequestHandler = (
  method: string,
  params: unknown,
  respond: (result: unknown) => void,
  respondError: (code: number, message: string) => void,
) => void;

export class AcpClient {
  private process: AcpProcess | null = null;
  private buffer = '';
  private nextId = 1;
  private pending = new Map<string | number, PendingRequest>();
  private notificationHandlers = new Map<string, NotificationHandler>();
  private agentRequestHandler: AgentRequestHandler | null = null;
  private crashed = false;
  private readonly cliPath: string;
  private readonly requestTimeoutMs = 30000;

  constructor(
    cliPath = process.env['KIRO_CLI_PATH'] ?? 'kiro-cli',
    private readonly spawnAcp: SpawnAcp = defaultSpawn,
    private readonly autoRestart = true,
  ) {
    this.cliPath = cliPath;
  }

  start(): void {
    if (this.process !== null) {
      throw new Error('AcpClient already started');
    }

    this.process = this.spawnAcp(this.cliPath, ['acp', '--agent-engine', 'v3']);
    this.buffer = '';

    // Newline-delimited JSON-RPC: one object per line.
    this.process.stdout?.on('data', (chunk) => {
      this.buffer += chunk.toString();
      let newline = this.buffer.indexOf('\n');
      while (newline >= 0) {
        const line = this.buffer.slice(0, newline).replace(/\r$/, '');
        this.buffer = this.buffer.slice(newline + 1);
        this.handleLine(line);
        newline = this.buffer.indexOf('\n');
      }
    });

    this.process.on('error', (err: Error) => {
      this.handleCrash(err);
    });

    this.process.on('exit', (code: number | null) => {
      if (!this.crashed) {
        this.handleCrash(new Error(`ACP process exited with code ${code ?? 'null'}`));
      }
    });

    this.process.stderr?.on('data', (chunk) => {
      // stderr is logs only, not protocol
      console.error('[ACP stderr]', chunk.toString());
    });
  }

  stop(): void {
    if (this.process !== null) {
      this.process.kill();
      this.process = null;
    }

    for (const [id, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(new Error('AcpClient stopped'));
      this.pending.delete(id);
    }
  }

  /**
   * Sends a JSON-RPC request. `timeoutMs: null` waits as long as it takes: a prompt turn can run
   * for minutes, and may wait on a permission that a person answers with a slow blink.
   */
  request(
    method: string,
    params: unknown,
    options: { timeoutMs?: number | null } = {},
  ): Promise<unknown> {
    if (this.process === null) {
      return Promise.reject(new Error('AcpClient not started'));
    }

    const id = this.nextId++;
    const message: JsonRpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };

    return new Promise<unknown>((resolve, reject) => {
      const timeoutMs = options.timeoutMs === undefined ? this.requestTimeoutMs : options.timeoutMs;
      const timer =
        timeoutMs === null
          ? undefined
          : setTimeout(() => {
              this.pending.delete(id);
              reject(new Error(`Request ${method} timed out after ${timeoutMs}ms`));
            }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.send(message);
    });
  }

  /** Sends a JSON-RPC notification (no id, no response). */
  notify(method: string, params: unknown): void {
    if (this.process === null) return;
    const message: JsonRpcNotification = { jsonrpc: '2.0', method, params };
    this.send(message);
  }

  onNotification(method: string, handler: NotificationHandler): void {
    this.notificationHandlers.set(method, handler);
  }

  onAgentRequest(handler: AgentRequestHandler): void {
    this.agentRequestHandler = handler;
  }

  private crashHandlers: Array<(error: Error) => void> = [];

  onCrash(handler: (error: Error) => void): void {
    this.crashHandlers.push(handler);
  }

  private handleLine(line: string): void {
    if (line.trim() === '') {
      return;
    }

    let message: JsonRpcResponse | JsonRpcNotification | JsonRpcRequest;
    try {
      message = JSON.parse(line) as JsonRpcResponse | JsonRpcNotification | JsonRpcRequest;
    } catch {
      console.error('[ACP] Invalid JSON:', line);
      return;
    }

    if ('id' in message && 'method' in message) {
      // Agent-to-client request
      this.handleAgentRequest(message);
    } else if ('id' in message) {
      // Response to our request
      this.handleResponse(message);
    } else if ('method' in message) {
      // Notification
      this.handleNotification(message);
    } else {
      console.error('[ACP] Unknown message type:', message);
    }
  }

  private handleResponse(response: JsonRpcResponse): void {
    const pending = this.pending.get(response.id);
    if (pending === undefined) {
      console.error('[ACP] Received response for unknown request id:', response.id);
      return;
    }

    clearTimeout(pending.timer);
    this.pending.delete(response.id);

    if (response.error !== undefined) {
      pending.reject(new Error(`JSON-RPC error ${response.error.code}: ${response.error.message}`));
    } else {
      pending.resolve(response.result);
    }
  }

  private handleNotification(notification: JsonRpcNotification): void {
    const handler = this.notificationHandlers.get(notification.method);
    if (handler !== undefined) {
      handler(notification.params);
    }
  }

  private handleAgentRequest(request: JsonRpcRequest): void {
    const respond = (result: unknown): void => {
      const response: JsonRpcResponse = {
        jsonrpc: '2.0',
        id: request.id,
        result,
      };
      this.send(response);
    };

    const respondError = (code: number, message: string): void => {
      const response: JsonRpcResponse = {
        jsonrpc: '2.0',
        id: request.id,
        error: { code, message },
      };
      this.send(response);
    };

    if (this.agentRequestHandler !== null) {
      this.agentRequestHandler(request.method, request.params, respond, respondError);
    } else {
      // Auto-reply -32601 for unsupported methods
      respondError(-32601, 'Method not found');
    }
  }

  private handleCrash(error: Error): void {
    if (this.crashed) {
      return;
    }
    this.crashed = true;
    console.error('[ACP] Process crashed:', error.message);
    for (const handler of this.crashHandlers) handler(error);

    // Clean up
    this.stop();

    if (!this.autoRestart) return;
    // Restart after 1 second
    setTimeout(() => {
      console.log('[ACP] Restarting...');
      this.crashed = false;
      try {
        this.start();
      } catch (err) {
        console.error('[ACP] Restart failed:', err);
      }
    }, 1000);
  }

  private send(message: JsonRpcRequest | JsonRpcResponse | JsonRpcNotification): void {
    if (this.process?.stdin === null || this.process?.stdin === undefined) {
      throw new Error('Cannot send: process stdin not available');
    }

    const line = JSON.stringify(message) + '\n';
    this.process.stdin.write(line, 'utf-8');
  }
}
