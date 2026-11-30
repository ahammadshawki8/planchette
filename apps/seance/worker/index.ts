export interface Env {
  // Bound static asset handler (configured in wrangler.jsonc).
  ASSETS: Fetcher;
  // Set via: wrangler secret put GROQ_API_KEY
  // Not used until Tier 2 (phrase and transcribe routes).
  GROQ_API_KEY?: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health') {
        return jsonResponse(
          { ok: true, service: 'planchette', time: new Date().toISOString() },
          200,
        );
      }
      // TODO(tier-2): add /api/phrases and /api/transcribe here.
      return jsonResponse({ error: 'not_found' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
