// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker, { resetRateLimitForTests } from './index.js';

interface FakeEnv {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  GROQ_API_KEY?: string;
}

function makeEnv(assetsFetch?: (req: Request) => Promise<Response>): FakeEnv {
  return {
    ASSETS: {
      fetch: assetsFetch ?? (() => Promise.resolve(new Response('asset', { status: 200 }))),
    },
  };
}

function makeCtx() {
  return {
    waitUntil: vi.fn(),
    passThroughOnException: () => undefined,
  } as unknown as Parameters<typeof worker.fetch>[2];
}

describe('Worker /api/health', () => {
  it('returns 200 with ok:true', async () => {
    const req = new Request('https://example.com/api/health');
    const res = await worker.fetch(req, makeEnv() as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<Record<string, unknown>>();
    expect(body.ok).toBe(true);
    expect(body.service).toBe('planchette');
    expect(typeof body.time).toBe('string');
  });

  it('sets Cache-Control: no-store', async () => {
    const req = new Request('https://example.com/api/health');
    const res = await worker.fetch(req, makeEnv() as never, makeCtx());

    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('sets security headers', async () => {
    const req = new Request('https://example.com/api/health');
    const res = await worker.fetch(req, makeEnv() as never, makeCtx());

    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
  });
});

describe('Worker /api/phrases', () => {
  beforeEach(() => {
    resetRateLimitForTests();
    vi.restoreAllMocks();
    // Clear rate limit state between tests
    const rateLimitMap = (globalThis as unknown as { rateLimitMap?: Map<string, unknown> })
      .rateLimitMap;
    rateLimitMap?.clear();
  });

  const validRequest = {
    partnerUtterance: 'Do you want tea or water?',
    sentenceSoFar: '',
    prefix: '',
    recentLines: ['I am fine'],
    hourOfDay: 10,
  };

  it('returns phrases from Groq on valid request', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  phrases: [
                    { text: 'Water please', score: 0.6 },
                    { text: 'Tea please', score: 0.4 },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: Array<{ text: string; score: number }> }>();
    expect(body.phrases).toHaveLength(2);
    expect(body.phrases[0]?.text).toBe('Water please');
    expect(body.phrases[0]?.score).toBeCloseTo(0.6);
  });

  it('returns 400 on missing field', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify({ partnerUtterance: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(400);
  });

  it('returns 400 on string too long', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify({ ...validRequest, partnerUtterance: 'x'.repeat(501) }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(400);
  });

  it('returns 413 on body over 4 KB', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const largeBody = { ...validRequest, partnerUtterance: 'x'.repeat(5000) };
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(largeBody),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(413);
  });

  it('returns degraded on missing GROQ_API_KEY', async () => {
    const env = makeEnv();
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: unknown[]; degraded?: boolean }>();
    expect(body.degraded).toBe(true);
    expect(body.phrases).toEqual([]);
  });

  it('returns degraded on upstream 500', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('error', { status: 500 }));
    vi.stubGlobal('fetch', mockFetch);
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: unknown[]; degraded?: boolean }>();
    expect(body.degraded).toBe(true);
  });

  it('returns degraded on timeout', async () => {
    // A slow upstream that, like real fetch, rejects when its signal aborts.
    const mockFetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', mockFetch);
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: unknown[]; degraded?: boolean }>();
    expect(body.degraded).toBe(true);
  });

  it('returns 429 on rate limit exceeded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });

    // Make 30 requests
    for (let i = 0; i < 30; i++) {
      const req = new Request('https://example.com/api/phrases', {
        method: 'POST',
        body: JSON.stringify(validRequest),
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '127.0.0.1' },
      });
      await worker.fetch(req, env as never, makeCtx());
    }

    // 31st request should be rate-limited
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '127.0.0.1' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(429);
  });

  it('returns cached response on cache hit', async () => {
    const cachedBody = { phrases: [{ text: 'Cached', score: 1.0 }] };
    const cachedResponse = new Response(JSON.stringify(cachedBody), { status: 200 });
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(cachedResponse), put: vi.fn() },
    });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: Array<{ text: string; score: number }> }>();
    expect(body.phrases[0]?.text).toBe('Cached');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('falls back to the next model when the first is rate limited', async () => {
    const ok = new Response(
      JSON.stringify({
        choices: [
          { message: { content: JSON.stringify({ phrases: [{ text: 'Water', score: 1 }] }) } },
        ],
      }),
      { status: 200 },
    );
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 429 }))
      .mockResolvedValueOnce(ok);
    vi.stubGlobal('fetch', mockFetch);
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());
    const body = await res.json<{ phrases: Array<{ text: string }>; degraded?: boolean }>();
    expect(body.degraded).toBeUndefined();
    expect(body.phrases[0]?.text).toBe('Water');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondInit = (mockFetch.mock.calls[1] as [string, { body: string }])[1];
    const second = JSON.parse(secondInit.body) as { model: string };
    expect(second.model).toBe('openai/gpt-oss-120b');
  });

  it('strips non-ASCII characters from phrase text', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  phrases: [{ text: 'Hello \u{1F60A} world', score: 1.0 }],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(null), put: vi.fn() },
    });

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const req = new Request('https://example.com/api/phrases', {
      method: 'POST',
      body: JSON.stringify(validRequest),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ phrases: Array<{ text: string; score: number }> }>();
    expect(body.phrases[0]?.text).toBe('Hello  world');
  });
});

describe('Worker /api/transcribe', () => {
  beforeEach(() => {
    resetRateLimitForTests();
    vi.restoreAllMocks();
  });

  it('returns transcription from Groq on valid audio', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ text: 'Hello world' }), { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const audioBlob = new Blob(['fake audio data'], { type: 'audio/webm' });
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: audioBlob,
      headers: { 'Content-Type': 'audio/webm' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ text: string }>();
    expect(body.text).toBe('Hello world');
  });

  it('returns 415 on unsupported MIME type', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const audioBlob = new Blob(['fake audio'], { type: 'audio/mpeg' });
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: audioBlob,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(415);
  });

  it('returns 413 on audio over 1 MB', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const largeBlob = new Blob([new Uint8Array(1048577)], { type: 'audio/webm' });
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: largeBlob,
      headers: { 'Content-Type': 'audio/webm' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(413);
  });

  it('returns degraded on upstream error', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('error', { status: 500 }));
    vi.stubGlobal('fetch', mockFetch);

    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const audioBlob = new Blob(['fake audio'], { type: 'audio/webm' });
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: audioBlob,
      headers: { 'Content-Type': 'audio/webm' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ text: string; degraded?: boolean }>();
    expect(body.degraded).toBe(true);
    expect(body.text).toBe('');
  });

  it('returns degraded on missing GROQ_API_KEY', async () => {
    const env = makeEnv();
    const audioBlob = new Blob(['fake audio'], { type: 'audio/webm' });
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: audioBlob,
      headers: { 'Content-Type': 'audio/webm' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(200);
    const body = await res.json<{ text: string; degraded?: boolean }>();
    expect(body.degraded).toBe(true);
  });

  it('applies rate limit', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const audioBlob = new Blob(['fake'], { type: 'audio/webm' });

    // Make 30 requests
    for (let i = 0; i < 30; i++) {
      const req = new Request('https://example.com/api/transcribe', {
        method: 'POST',
        body: audioBlob.slice(0),
        headers: { 'Content-Type': 'audio/webm', 'CF-Connecting-IP': '127.0.0.1' },
      });
      await worker.fetch(req, env as never, makeCtx());
    }

    // 31st request
    const req = new Request('https://example.com/api/transcribe', {
      method: 'POST',
      body: audioBlob,
      headers: { 'Content-Type': 'audio/webm', 'CF-Connecting-IP': '127.0.0.1' },
    });
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(res.status).toBe(429);
  });
});

describe('Worker unknown /api/* path', () => {
  it('returns 404 JSON with error:not_found', async () => {
    const req = new Request('https://example.com/api/unknown-route');
    const res = await worker.fetch(req, makeEnv() as never, makeCtx());

    expect(res.status).toBe(404);
    const body = await res.json<Record<string, unknown>>();
    expect(body.error).toBe('not_found');
  });
});

describe('Worker non-API path', () => {
  it('delegates to ASSETS', async () => {
    let delegated = false;
    const env = makeEnv((r) => {
      delegated = true;
      expect(r.url).toBe('https://example.com/');
      return Promise.resolve(new Response('<html>', { status: 200 }));
    });

    const req = new Request('https://example.com/');
    const res = await worker.fetch(req, env as never, makeCtx());

    expect(delegated).toBe(true);
    expect(res.status).toBe(200);
  });

  it('delegates nested paths to ASSETS', async () => {
    let received: string | undefined;
    const env = makeEnv((r) => {
      received = r.url;
      return Promise.resolve(new Response('js', { status: 200 }));
    });

    const req = new Request('https://example.com/assets/app.js');
    await worker.fetch(req, env as never, makeCtx());

    expect(received).toBe('https://example.com/assets/app.js');
  });
});

describe('Worker /api/speak', () => {
  const cacheStore = new Map<string, Response>();

  beforeEach(() => {
    resetRateLimitForTests();
    vi.restoreAllMocks();
    cacheStore.clear();
    vi.stubGlobal('caches', {
      default: {
        match: (req: Request) => Promise.resolve(cacheStore.get(req.url)?.clone()),
        put: (req: Request, res: Response) => {
          cacheStore.set(req.url, res);
          return Promise.resolve();
        },
      },
    });
  });

  const speakRequest = (body: unknown): Request =>
    new Request('https://example.com/api/speak', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });

  it('returns Orpheus audio for a valid line and voice', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response(new Uint8Array([82, 73, 70, 70])));
    vi.stubGlobal('fetch', mockFetch);
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const waitUntil = vi.fn();
    const ctx = { waitUntil, passThroughOnException: () => undefined } as unknown as Parameters<
      typeof worker.fetch
    >[2];

    const res = await worker.fetch(
      speakRequest({ text: 'I want water', voice: 'hannah' }),
      env as never,
      ctx,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('audio/wav');
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/audio/speech');
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: 'canopylabs/orpheus-v1-english',
      voice: 'hannah',
      input: 'I want water',
    });
    expect(waitUntil).toHaveBeenCalled();
  });

  it('serves a repeated line from the cache without calling Groq again', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', mockFetch);
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      passThroughOnException: () => undefined,
    } as unknown as Parameters<typeof worker.fetch>[2];
    // waitUntil receives the cache.put promise; let it finish before the second request.
    await worker.fetch(speakRequest({ text: 'Thank you', voice: 'troy' }), env as never, ctx);
    await Promise.all(pending);

    const res = await worker.fetch(
      speakRequest({ text: 'Thank you', voice: 'troy' }),
      env as never,
      ctx,
    );
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown voices and empty text', async () => {
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const bad = await worker.fetch(
      speakRequest({ text: 'hi', voice: 'someone' }),
      env as never,
      makeCtx(),
    );
    const empty = await worker.fetch(
      speakRequest({ text: '  ', voice: 'hannah' }),
      env as never,
      makeCtx(),
    );
    expect(bad.status).toBe(400);
    expect(empty.status).toBe(400);
  });

  it('answers 503 when the voice is unavailable, so the browser uses its own voice', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('terms', { status: 400 })));
    const env = makeEnv();
    env.GROQ_API_KEY = 'test-key';
    const res = await worker.fetch(
      speakRequest({ text: 'I am cold', voice: 'diana' }),
      env as never,
      makeCtx(),
    );
    expect(res.status).toBe(503);

    const noKey = await worker.fetch(
      speakRequest({ text: 'I am cold', voice: 'diana' }),
      makeEnv() as never,
      makeCtx(),
    );
    expect(noKey.status).toBe(503);
  });
});
