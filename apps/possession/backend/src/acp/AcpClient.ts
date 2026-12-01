// apps/possession/backend/src/acp/AcpClient.ts

import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  SessionRequestPermissionParams,
  SessionRequestPermissionResult,
  SessionUpdateParams,
} from './types.js';

type RequestResolver = (result: unknown) => void;
type RequestRejecter = (error: Error) => void;

interface PendingRequest {
  resolve: RequestResolver;
  reject: RequestRejecter;
  timer: NodeJS.Timeout;
}

type NotificationHandler = (params: unknown) => void;
type AgentRequestHandler = (
  method: string,
  params: unknown,
  respond: (result: unknown) => void,
  respondError: (code: number, message: string) => void,
) => void;

export class AcpClient {
  private process: ChildProcess | null = null;
  private readline: Interface | null = null;
  private nextId = 1;
  private pending = new Map<string | number, PendingRequest>();
  private notificationHandlers = new Map<string, NotificationHandler>();
  private agentRequestHandler: AgentRequestHandler | null = null;
  private crashed = false;
  private readonly cliPath: string;
  private readonly requestTimeoutMs = 30000;

  constructor(cliPath = process.env['KIRO_CLI_PATH'] ?? 'kiro-cli') {
    this.cliPath = cliPath;
  }

  start(): void {
    if (this.process !== null) {
      throw new Error('AcpClient already started');
    }

    this.process = spawn(this.cliPath, ['acp', '--agent-engine', 'v3'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.readline = createInterface({
      input: this.process.stdout,
      crlfDelay: Infinity,
    });

    this.readline.on('line', (line: string) => {
      this.handleLine(line);
    });

    this.process.on('error', (err: Error) => {
      this.handleCrash(err);
    });

    this.process.on('exit', (code: number | null) => {
      if (!this.crashed) {
        this.handleCrash(new Error(`ACP process exited with code ${code ?? 'null'}`));
      }
    });

    this.process.stderr?.on('data', (chunk: Buffer) => {
      // stderr is logs only, not protocol
      console.error('[ACP stderr]', chunk.toString('utf-8'));
    });
  }

  stop(): void {
    if (this.readline !== null) {
      this.readline.close();
      this.readline = null;
    }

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

  async request(method: string, params: unknown): Promise<unknown> {
    if (this.process === null) {
      throw new Error('AcpClient not started');
    }

    const id = this.nextId++;
    const message: JsonRpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };

    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Request ${method} timed out after ${this.requestTimeoutMs}ms`));
      }, this.requestTimeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.send(message);
    });
  }

  onNotification(method: string, handler: NotificationHandler): void {
    this.notificationHandlers.set(method, handler);
  }

  onAgentRequest(handler: AgentRequestHandler): void {
    this.agentRequestHandler = handler;
  }

  onCrash(handler: (error: Error) => void): void {
    this.on('crash', handler);
  }

  private eventHandlers = new Map<string, Array<(arg: unknown) => void>>();

  private on(event: string, handler: (arg: unknown) => void): void {
    const handlers = this.eventHandlers.get(event) ?? [];
    handlers.push(handler);
    this.eventHandlers.set(event, handlers);
  }

  private emit(event: string, arg: unknown): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers !== undefined) {
      for (const handler of handlers) {
        handler(arg);
      }
    }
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
      this.handleAgentRequest(message as JsonRpcRequest);
    } else if ('id' in message) {
      // Response to our request
      this.handleResponse(message as JsonRpcResponse);
    } else if ('method' in message) {
      // Notification
      this.handleNotification(message as JsonRpcNotification);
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
      pending.reject(
        new Error(
          `JSON-RPC error ${response.error.code}: ${response.error.message}`,
        ),
      );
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
    this.emit('crash', error);

    // Clean up
    this.stop();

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
