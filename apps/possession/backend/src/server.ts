// apps/possession/backend/src/server.ts

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { AcpClient } from './acp/AcpClient.js';
import { SessionManager, type SessionEvent } from './acp/SessionManager.js';
import { TaskParser, type Task } from './tasks/TaskParser.js';
import { validateProjectPath, parseRootsEnv, ForbiddenPathError } from './util/paths.js';
import { verifyHmacSignature, HmacVerificationError } from './util/hmac.js';

const APP_VERSION = '0.1.0';
const DEV_MODE = process.env['POSSESSION_DEV'] === '1';
const APP_PREFIX = '/apps/possession';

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
  private activeProject: string | null = null;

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

    const secretPath = join(homedir(), '.kiro', 'crew', 'apps', 'possession', '.app_secret');
    if (existsSync(secretPath)) {
      return readFileSync(secretPath, 'utf-8').trim();
    }
    throw new Error(
      'CREW_APP_SECRET is not set and ~/.kiro/crew/apps/possession/.app_secret was not found. ' +
        'Set POSSESSION_DEV=1 to run standalone without HMAC.',
    );
  }

  /** Each allowed root that holds a .kiro folder, plus its direct children that do. */
  private listProjects(): Array<{ name: string; path: string }> {
    const projects: Array<{ name: string; path: string }> = [];
    for (const root of this.allowedRoots) {
      if (existsSync(join(root, '.kiro'))) projects.push({ name: basename(root), path: root });
      try {
        for (const entry of readdirSync(root, { withFileTypes: true })) {
          const path = join(root, entry.name);
          if (entry.isDirectory() && existsSync(join(path, '.kiro'))) {
            projects.push({ name: entry.name, path });
          }
        }
      } catch {
        // An unreadable root simply contributes no projects.
      }
    }
    return projects;
  }

  /** Open tasks from every <project>/.kiro/specs/<spec>/tasks.md. */
  private listTasks(projectPath: string): Task[] {
    const specsDir = join(projectPath, '.kiro', 'specs');
    if (!existsSync(specsDir)) return [];
    const tasks: Task[] = [];
    for (const entry of readdirSync(specsDir, { withFileTypes: true })) {
      const file = join(specsDir, entry.name, 'tasks.md');
      if (entry.isDirectory() && existsSync(file)) {
        tasks.push(...TaskParser.parse(readFileSync(file, 'utf-8'), entry.name));
      }
    }
    return tasks;
  }

  start(): void {
    const server = createServer((req, res) => {
      this.handleRequest(req, res).catch((err: unknown) => {
        if (err instanceof SyntaxError) {
          this.sendError(res, 400, 'Invalid JSON body');
          return;
        }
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
    // Behind the Crew gateway the path may keep its /apps/possession prefix; accept both forms.
    if (url.pathname.startsWith(APP_PREFIX)) url.pathname = url.pathname.slice(APP_PREFIX.length);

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

  private async handleApiRoute(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const path = url.pathname;

    if (req.method === 'GET' && path === '/api/projects') {
      this.sendJson(res, 200, { projects: this.listProjects() });
      return;
    }

    if (req.method === 'POST' && path === '/api/session') {
      const body = await this.readJsonBody<{ projectPath: string }>(req);
      try {
        validateProjectPath(body.projectPath, this.allowedRoots);
        const sessionId = await this.sessionManager.getOrCreateSession(body.projectPath);
        this.activeSession = sessionId;
        this.activeProject = body.projectPath;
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

      this.sendJson(res, 200, {
        tasks: this.activeProject === null ? [] : this.listTasks(this.activeProject),
      });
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
        const task =
          this.activeProject === null
            ? undefined
            : this.listTasks(this.activeProject).find((t) => t.taskId === body.taskId);
        const where = task === undefined ? 'its spec' : `.kiro/specs/${task.specName}/tasks.md`;
        promptText = `Implement ${body.taskId} from ${where} exactly as written, then tick its checkbox.`;
      } else if (body.text !== undefined) {
        promptText = body.text;
      } else {
        this.sendError(res, 400, 'Either text or taskId required');
        return;
      }

      // A turn can run for minutes: reply now, progress arrives through /api/events.
      this.sessionManager.sendPrompt(this.activeSession, promptText).catch((err: unknown) => {
        console.error('[possession] prompt failed:', err instanceof Error ? err.message : err);
      });
      this.sendJson(res, 202, { status: 'sent' });
      return;
    }

    if (req.method === 'POST' && path === '/api/permission') {
      const body = await this.readJsonBody<{ requestId: string; optionId: string }>(req);
      this.sessionManager.respondToPermission(body.requestId, body.optionId);
      this.sendJson(res, 200, { status: 'responded' });
      return;
    }

    if (req.method === 'POST' && path === '/api/cancel') {
      if (this.activeSession !== null) {
        this.sessionManager.cancel(this.activeSession);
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

    if (req.method === 'POST' && path === '/api/familiar/import') {
      const body = await this.readBody(req);
      if (body.length > 1024 * 1024) {
        this.sendError(res, 413, 'Payload too large (max 1 MB)');
        return;
      }

      try {
        const data = JSON.parse(body) as { history?: Array<{ text?: string; atMs?: number }> };
        if (
          data.history === undefined ||
          !Array.isArray(data.history) ||
          data.history.some(
            (entry) =>
              typeof entry !== 'object' ||
              entry === null ||
              typeof entry.text !== 'string' ||
              typeof entry.atMs !== 'number',
          )
        ) {
          this.sendError(res, 400, 'Invalid history format');
          return;
        }

        const dataDir =
          process.env['POSSESSION_DATA_DIR'] ?? join(homedir(), '.planchette', 'possession');
        if (!existsSync(dataDir)) {
          await import('node:fs/promises').then((fs) => fs.mkdir(dataDir, { recursive: true }));
        }

        const importPath = join(dataDir, 'seance-import.json');
        await import('node:fs/promises').then((fs) =>
          fs.writeFile(importPath, JSON.stringify(data, null, 2), 'utf-8'),
        );

        this.sendJson(res, 200, { status: 'imported', count: data.history.length });
      } catch (err) {
        if (err instanceof SyntaxError) {
          this.sendError(res, 400, 'Invalid JSON');
        } else {
          throw err;
        }
      }
      return;
    }

    if (req.method === 'GET' && path === '/api/familiar/summary') {
      const dataDir =
        process.env['POSSESSION_DATA_DIR'] ?? join(homedir(), '.planchette', 'possession');
      const importPath = join(dataDir, 'seance-import.json');

      if (!existsSync(importPath)) {
        this.sendJson(res, 200, { summary: 'No communication history imported yet.' });
        return;
      }

      try {
        const content = readFileSync(importPath, 'utf-8');
        const data = JSON.parse(content) as { history: Array<{ text: string; atMs: number }> };

        const yesterday = Date.now() - 24 * 60 * 60 * 1000;
        const recentHistory = data.history.filter((entry) => entry.atMs > yesterday);

        if (recentHistory.length === 0) {
          this.sendJson(res, 200, { summary: 'No communication recorded in the last 24 hours.' });
          return;
        }

        const phrases = new Map<string, number>();
        for (const entry of recentHistory) {
          const normalized = entry.text.toLowerCase().trim();
          if (normalized !== '') {
            phrases.set(normalized, (phrases.get(normalized) ?? 0) + 1);
          }
        }

        const topPhrases = Array.from(phrases.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([phrase, count]) => `${phrase} (${count}x)`)
          .join(', ');

        const summary = `${recentHistory.length} communications in the last 24 hours. Frequent: ${topPhrases}`;

        this.sendJson(res, 200, { summary: summary.slice(0, 600) });
      } catch (err) {
        this.sendJson(res, 200, { summary: 'Failed to read communication history.' });
      }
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

// Start the server when this file is run directly (works on Windows paths too).
const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  new PossessionServer().start();
}
