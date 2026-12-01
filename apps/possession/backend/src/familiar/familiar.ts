// apps/possession/backend/src/familiar/familiar.ts

/** One spoken line from a Seance export. */
export interface SpokenLine {
  text: string;
  atMs: number;
}

export const MAX_IMPORT_BYTES = 1024 * 1024;
export const MAX_SUMMARY_CHARS = 600;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ImportResult =
  { ok: true; history: SpokenLine[] } | { ok: false; status: 400 | 413; error: string };

/** Validates a Seance export body: { history: [{ text, atMs }] }, at most 1 MB. */
export function parseSeanceExport(body: string): ImportResult {
  if (Buffer.byteLength(body, 'utf-8') > MAX_IMPORT_BYTES) {
    return { ok: false, status: 413, error: 'Payload too large (max 1 MB)' };
  }
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON' };
  }
  const history = (data as { history?: unknown } | null)?.history;
  if (!Array.isArray(history)) {
    return { ok: false, status: 400, error: 'Invalid history format' };
  }
  const lines: SpokenLine[] = [];
  for (const entry of history as unknown[]) {
    const e = entry as { text?: unknown; atMs?: unknown } | null;
    if (
      e === null ||
      typeof e !== 'object' ||
      typeof e.text !== 'string' ||
      typeof e.atMs !== 'number' ||
      !Number.isFinite(e.atMs)
    ) {
      return { ok: false, status: 400, error: 'Invalid history format' };
    }
    lines.push({ text: e.text, atMs: e.atMs });
  }
  return { ok: true, history: lines };
}

function partOfDay(atMs: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = new Date(atMs).getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

/** Keeps the summary plain ASCII however the lines were typed. */
function clean(text: string): string {
  return text
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A short, kind caregiver summary of the last 24 hours (P7): how often the person spoke, their
 * most frequent lines, and when they were most talkative. Counts only, no medical claims.
 */
export function summarize(history: readonly SpokenLine[], nowMs: number): string {
  const recent = history.filter((l) => l.atMs > nowMs - DAY_MS && l.atMs <= nowMs);
  if (recent.length === 0) return 'No messages in the last 24 hours.';

  const counts = new Map<string, number>();
  const shown = new Map<string, string>(); // first spoken form of each line
  const parts = new Map<string, number>();
  for (const line of recent) {
    const text = clean(line.text).slice(0, 40);
    const key = text.toLowerCase();
    if (key !== '') {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (!shown.has(key)) shown.set(key, text);
    }
    const part = partOfDay(line.atMs);
    parts.set(part, (parts.get(part) ?? 0) + 1);
  }

  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([key, n]) => {
      const text = shown.get(key) ?? key;
      return n > 1 ? `"${text}" ${String(n)} times` : `"${text}" once`;
    });
  const busiest = [...parts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'day';
  const noun = recent.length === 1 ? 'message' : 'messages';

  const summary =
    `In the last 24 hours they shared ${String(recent.length)} ${noun}, mostly in the ${busiest}.` +
    (top.length > 0 ? ` Most often: ${top.join(', ')}.` : '');
  return summary.slice(0, MAX_SUMMARY_CHARS);
}
