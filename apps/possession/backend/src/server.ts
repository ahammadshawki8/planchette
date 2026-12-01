// apps/possession/backend/src/server.ts

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { AcpClient } from './acp/AcpClient.js';
import { SessionManager, type SessionEvent } from './acp/SessionManager.js';
import { TaskParser, type Task } from './tasks/TaskParser.js';
import { validateProjectPath, parseRootsEnv, ForbiddenPathError } from './util/paths.js';
import { verifyHmacSignature, HmacVerificationError } from './util/hmac.js';

const APP_VERSION = '0.1.0';
const DEV_MODE = process.env['POSSESSION_DEV'] === '1';

interface EventEntry {
  seq: number;
  event: SessionEvent;
}

class PossessionServer {
  private readonly port: number;
  private readonly secret: string | null;
  private readonly allowedRoots: string[];
  private readonly client: AcpClient;
  private readonly sessionManager: SessionManager;
  private readonly events: EventEntry[] = [];
  private nextEventSeq = 1;
  private activeSession: string | null = null;

  constructor() {
    this.port = this.resolvePort();
    this.secret = DEV_MODE ? null : this.resolveSecret();
    this.allowedRoots = parseRootsEnv(process.env['POSSESSION_ROOTS']);

    this.client = new AcpClient();
    this.sessionManager = new SessionManager(this.client, APP_VERSION);

    this.sessionManager.onEvent((event) => {
      this.events.push({ seq: this.nextEventSeq++, event });
      // Keep last 100 events only
      if (this.events.length > 100) {
        this.events.shift();
      }
    });

    this.client.start();
  }

  private resolvePort(): number {
    const portStr =
      process.env['PORT'] ??
      process.env['KIROCREW_APP_PORT'] ??
      process.argv.find((arg) => arg.startsWith('--port='))?.slice(7);

    return portStr !== undefined ? parseInt(portStr, 10) : 4600;
  }

  private resolveSecret(): string {
    const envSecret = process.env['CREW_APP_SECRET'];
    if (envSecret !== undefined && envSecret !== '') {
      return envSecret;
    }

    // Try reading from ~/.kiro/crew/apps/possession/.app_secret
    const secretPath = join(homedir(), '.kiro', 'crew', 'apps', 'possession', '.app_secret');
    try {
      // Note: This should be async, but for simplicity in constructor we'll throw
      // In production, the env var should be set
      throw new Error(
        'CREW_APP_SECRET not set. Set POSSESSION_DEV=1 for development mode without HMAC.',
      );
    } catch {
      throw new Error(
        'CREW_APP_SECRET not set and ~/.kiro/crew/apps/possession/.app_secret not found',
      );
    }
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => {
      this.handleRequest(req, res).catch((err: Error) => {
        console.error('Request handler error:', err);
        this.sendError(res, 500, 'Internal server error');
      });
    });

    server.listen(this.port, () => {
      console.log(`Possession backend listening on port ${this.port}`);
    });
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', `http://localhost:${this.port}`);

    // Health check endpoint
    if (req.method === 'GET' && url.pathname === '/health') {
      this.sendJson(res, 200, { status: 'ok' });
      return;
    }

    // API routes require HMAC verification (unless DEV_MODE)
    if (url.pathname.startsWith('/api/')) {
      if (!DEV_MODE && this.secret !== null) {
        const body = await this.readBody(req);
        try {
          verifyHmacSignature(req.headers['x-crew-proxy'] as string | undefined, this.secret, {
            method: req.method ?? 'GET',
            path: url.pathname + url.search,
            body,
          });
        } catch (err) {
          if (err instanceof HmacVerificationError) {
            this.sendError(res, 401, err.message);
            return;
          }
          throw err;
        }
      }

      await this.handleApiRoute(req, res, url);
      return;
    }

    this.sendError(res, 404, 'Not found');
  }

  private async handleApiRoute(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ): Promise<void> {
    const path = url.pathname;

    if (req.method === 'GET' && path === '/api/projects') {
      this.sendJson(res, 200, { roots: this.allowedRoots });
      return;
    }

    if (req.method === 'POST' && path === '/api/session') {
      const body = await this.readJsonBody<{ projectPath: string }>(req);
      try {
        validateProjectPath(body.projectPath, this.allowedRoots);
        const sessionId = await this.sessionManager.getOrCreateSession(body.projectPath);
        this.activeSession = sessionId;
        this.sendJson(res, 200, { sessionId });
      } catch (err) {
        if (err instanceof ForbiddenPathError) {
          this.sendError(res, 403, err.message);
        } else {
          throw err;
        }
      }
      return;
    }

    if (req.method === 'GET' && path === '/api/tasks') {
      if (this.activeSession === null) {
        this.sendError(res, 400, 'No active session');
        return;
      }

      // Parse tasks from .kiro/specs/*/tasks.md
      // For now, return empty array (filesystem access would be needed)
      this.sendJson(res, 200, { tasks: [] });
      return;
    }

    if (req.method === 'POST' && path === '/api/prompt') {
      if (this.activeSession === null) {
        this.sendError(res, 400, 'No active session');
        return;
      }

      const body = await this.readJsonBody<{ text?: string; taskId?: string }>(req);
      let promptText: string;

      if (body.taskId !== undefined) {
        promptText = `Implement ${body.taskId} from the spec exactly as written in tasks.md, then tick it`;
      } else if (body.text !== undefined) {
        promptText = body.text;
      } else {
        this.sendError(res, 400, 'Either text or taskId required');
        return;
      }

      await this.sessionManager.sendPrompt(this.activeSession, promptText);
      this.sendJson(res, 200, { status: 'sent' });
      return;
    }

    if (req.method === 'POST' && path === '/api/permission') {
      const body = await this.readJsonBody<{ requestId: string; optionId: string }>(req);
      await this.sessionManager.respondToPermission(body.requestId, body.optionId);
      this.sendJson(res, 200, { status: 'responded' });
      return;
    }

    if (req.method === 'POST' && path === '/api/cancel') {
      if (this.activeSession !== null) {
        await this.sessionManager.cancel(this.activeSession);
      }
      this.sendJson(res, 200, { status: 'cancelled' });
      return;
    }

    if (req.method === 'GET' && path === '/api/events') {
      const since = url.searchParams.get('since');
      const sinceSeq = since !== null ? parseInt(since, 10) : 0;

      const filtered = this.events.filter((entry) => entry.seq > sinceSeq);
      this.sendJson(res, 200, { events: filtered });
      return;
    }

    this.sendError(res, 404, 'API endpoint not found');
  }

  private async readBody(req: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks).toString('utf-8');
  }

  private async readJsonBody<T>(req: IncomingMessage): Promise<T> {
    const body = await this.readBody(req);
    return JSON.parse(body) as T;
  }

  private sendJson(res: ServerResponse, status: number, data: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  }

  private sendError(res: ServerResponse, status: number, message: string): void {
    this.sendJson(res, status, { error: message });
  }
}

// Start server if run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = new PossessionServer();
  server.start().catch((err: Error) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
