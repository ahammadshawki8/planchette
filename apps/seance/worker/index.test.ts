// @vitest-environment node
import { describe, it, expect } from 'vitest';
import worker from './index.js';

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
    waitUntil: () => undefined,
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
