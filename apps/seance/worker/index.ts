export interface Env {
  // Bound static asset handler (configured in wrangler.jsonc).
  ASSETS: Fetcher;
  // Set via: wrangler secret put GROQ_API_KEY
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

interface PhrasesRequest {
  partnerUtterance: string;
  sentenceSoFar: string;
  prefix: string;
  recentLines: string[];
  hourOfDay: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();

/** Test hook: the limiter lives in isolate memory, so tests start from a clean slate. */
export function resetRateLimitForTests(): void {
  rateLimitMap.clear();
}

function cleanupRateLimit(): void {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap.entries()) {
    if (entry.resetAt < now) {
      rateLimitMap.delete(ip);
    }
  }
}

function checkRateLimit(ip: string): boolean {
  cleanupRateLimit();
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= 30) {
    return false;
  }
  entry.count++;
  return true;
}

/** A secret set through some shells carries a byte-order mark or a trailing newline. */
function cleanKey(key: string | undefined): string {
  return (key ?? '').replace(/^\uFEFF/, '').trim();
}

/** Tried in order; each Groq model has its own daily token quota. */
const PHRASE_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'] as const;

function stripNonAsciiPrintable(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, '');
}

async function sha256(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function handlePhrases(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!checkRateLimit(ip)) {
    return jsonResponse({ error: 'rate_limit_exceeded' }, 429);
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 4096) {
      return jsonResponse({ error: 'body_too_large' }, 413);
    }
    body = JSON.parse(text);
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  if (typeof body !== 'object' || body === null) {
    return jsonResponse({ error: 'invalid_body' }, 400);
  }

  const req = body as Record<string, unknown>;
  if (
    typeof req.partnerUtterance !== 'string' ||
    typeof req.sentenceSoFar !== 'string' ||
    typeof req.prefix !== 'string' ||
    !Array.isArray(req.recentLines) ||
    typeof req.hourOfDay !== 'number'
  ) {
    return jsonResponse({ error: 'missing_or_invalid_fields' }, 400);
  }

  if (
    req.partnerUtterance.length > 500 ||
    req.sentenceSoFar.length > 500 ||
    req.prefix.length > 500 ||
    req.recentLines.length > 5 ||
    req.recentLines.some((line) => typeof line !== 'string' || line.length > 500)
  ) {
    return jsonResponse({ error: 'field_too_long' }, 400);
  }

  const normalized: PhrasesRequest = {
    partnerUtterance: req.partnerUtterance,
    sentenceSoFar: req.sentenceSoFar,
    prefix: req.prefix,
    recentLines: req.recentLines as string[],
    hourOfDay: req.hourOfDay,
  };

  // The Cache API keys on a Request URL, not an arbitrary string.
  const cacheKey = new Request(
    `https://cache.planchette.internal/phrases/v1/${await sha256(JSON.stringify(normalized))}`,
  );
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const apiKey = cleanKey(env.GROQ_API_KEY);
  if (apiKey === '') {
    return jsonResponse({ phrases: [], degraded: true }, 200);
  }

  const systemPrompt = `You are helping a person who cannot speak. They use a communication board to reply. Given a question or statement from a family member or caregiver, and the person's current partial reply, suggest 6 to 8 short first-person replies they would likely choose. Each reply must be:
- Under 60 characters
- Plain everyday English
- A complete thought or phrase
- No medical advice or clinical language
Return JSON: { "phrases": [{ "text": "...", "score": 0.9 }, ...] }
Scores should sum to 1 and reflect likelihood.`;

  const userPrompt = `Partner said: "${normalized.partnerUtterance}"
Recent conversation: ${normalized.recentLines.join('; ')}
Current reply so far: "${normalized.sentenceSoFar}"
Current word prefix: "${normalized.prefix}"
Hour: ${normalized.hourOfDay}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);

  try {
    // Groq's free tier limits tokens per day per model: on a rate limit or server error, fall
    // back to the next model (each has its own quota), all within the same 2.5 s budget.
    let groqRes: Response | null = null;
    for (const model of PHRASE_MODELS) {
      groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          // gpt-oss models reason first: keep it short so the JSON fits the budget.
          ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
          max_tokens: 400,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      if (groqRes.status !== 429 && groqRes.status < 500) break;
      console.error('phrases: upstream status', groqRes.status, 'from', model);
    }
    if (groqRes === null) return jsonResponse({ phrases: [], degraded: true }, 200);

    clearTimeout(timeoutId);

    if (!groqRes.ok) {
      // Status only: never log request bodies or the key.
      console.error('phrases: upstream status', groqRes.status);
      return jsonResponse({ phrases: [], degraded: true }, 200);
    }

    const groqData = await groqRes.json<{
      choices?: Array<{ message?: { content?: string } }>;
    }>();
    const content = groqData.choices?.[0]?.message?.content;
    if (!content) {
      return jsonResponse({ phrases: [], degraded: true }, 200);
    }

    let parsed: { phrases?: Array<{ text?: unknown; score?: unknown }> };
    try {
      parsed = JSON.parse(content) as { phrases?: Array<{ text?: unknown; score?: unknown }> };
    } catch {
      return jsonResponse({ phrases: [], degraded: true }, 200);
    }

    if (!Array.isArray(parsed.phrases)) {
      return jsonResponse({ phrases: [], degraded: true }, 200);
    }

    const phrases = parsed.phrases
      .filter((p) => typeof p.text === 'string' && typeof p.score === 'number')
      .map((p) => ({
        text: stripNonAsciiPrintable(p.text as string).slice(0, 60),
        score: p.score as number,
      }))
      .filter((p) => p.text.length > 0 && Number.isFinite(p.score) && p.score >= 0);

    const total = phrases.reduce((s, p) => s + p.score, 0);
    if (total <= 0) {
      return jsonResponse({ phrases: [], degraded: true }, 200);
    }

    const normalized2 = phrases.map((p) => ({ text: p.text, score: p.score / total }));
    const response = jsonResponse({ phrases: normalized2 }, 200);
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('phrases: failed', err instanceof Error ? err.name : 'unknown');
    return jsonResponse({ phrases: [], degraded: true }, 200);
  }
}

async function handleTranscribe(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!checkRateLimit(ip)) {
    return jsonResponse({ error: 'rate_limit_exceeded' }, 429);
  }

  const contentType = request.headers.get('Content-Type') ?? '';
  const supportedTypes = ['audio/webm', 'audio/ogg', 'audio/wav', 'audio/mp4'];
  if (!supportedTypes.some((t) => contentType.includes(t))) {
    return jsonResponse({ error: 'unsupported_media_type' }, 415);
  }

  const contentLength = request.headers.get('Content-Length');
  if (contentLength && parseInt(contentLength, 10) > 1048576) {
    return jsonResponse({ error: 'body_too_large' }, 413);
  }

  const apiKey = cleanKey(env.GROQ_API_KEY);
  if (apiKey === '') {
    return jsonResponse({ text: '', degraded: true }, 200);
  }

  try {
    const formData = new FormData();
    const blob = await request.blob();
    if (blob.size > 1048576) {
      return jsonResponse({ error: 'body_too_large' }, 413);
    }
    // Whisper detects the format from the file name, so give it the right extension.
    const ext = (supportedTypes.find((t) => contentType.includes(t)) ?? 'audio/webm').split('/')[1];
    formData.append('file', blob, `audio.${ext ?? 'webm'}`);
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('language', 'en');

    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!groqRes.ok) {
      return jsonResponse({ text: '', degraded: true }, 200);
    }

    const groqData = await groqRes.json<{ text?: unknown }>();
    const text = typeof groqData.text === 'string' ? groqData.text : '';
    return jsonResponse({ text }, 200);
  } catch {
    return jsonResponse({ text: '', degraded: true }, 200);
  }
}

const SPEAK_VOICES = new Set(['hannah', 'diana', 'autumn', 'troy', 'daniel', 'austin']);
const SPEAK_MAX_CHARS = 200;

/**
 * Natural speech for a spoken line (Orpheus on Groq). Returns WAV audio, or 503 when the voice is
 * unavailable so the browser falls back to its own voice. Repeated lines come from the cache.
 */
async function handleSpeak(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!checkRateLimit(ip)) {
    return jsonResponse({ error: 'rate_limit_exceeded' }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  const req = body as { text?: unknown; voice?: unknown } | null;
  const text =
    typeof req?.text === 'string'
      ? stripNonAsciiPrintable(req.text).trim().slice(0, SPEAK_MAX_CHARS)
      : '';
  const voice = typeof req?.voice === 'string' ? req.voice : '';
  if (text === '' || !SPEAK_VOICES.has(voice)) {
    return jsonResponse({ error: 'missing_or_invalid_fields' }, 400);
  }

  const cacheKey = new Request(
    `https://cache.planchette.internal/speak/v1/${voice}/${await sha256(text)}`,
  );
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const apiKey = cleanKey(env.GROQ_API_KEY);
  if (apiKey === '') {
    return jsonResponse({ degraded: true }, 503);
  }

  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'canopylabs/orpheus-v1-english',
        voice,
        input: text,
        response_format: 'wav',
      }),
    });
    if (!groqRes.ok) {
      console.error('speak: upstream', groqRes.status);
      return jsonResponse({ degraded: true }, 503);
    }
    const audio = await groqRes.arrayBuffer();
    const response = new Response(audio, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'private, max-age=86400',
        ...SECURITY_HEADERS,
      },
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    console.error('speak: failed', err instanceof Error ? err.name : 'unknown');
    return jsonResponse({ degraded: true }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health') {
        return jsonResponse(
          { ok: true, service: 'planchette', time: new Date().toISOString() },
          200,
        );
      }
      if (url.pathname === '/api/phrases' && request.method === 'POST') {
        return handlePhrases(request, env, ctx);
      }
      if (url.pathname === '/api/transcribe' && request.method === 'POST') {
        return handleTranscribe(request, env);
      }
      if (url.pathname === '/api/speak' && request.method === 'POST') {
        return handleSpeak(request, env, ctx);
      }
      return jsonResponse({ error: 'not_found' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
