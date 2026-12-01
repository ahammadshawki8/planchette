import type { PersonalCacheData } from '@planchette/core';
import type { EngineState, Settings, SpokenLine } from './types.js';
import { validateSettings } from './settings.js';

const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MB

export interface DataExport {
  version: 1;
  settings: Settings;
  quickPhrases: string[];
  history: SpokenLine[];
  personal: PersonalCacheData;
}

export function buildExport(state: EngineState, cacheData: PersonalCacheData): DataExport {
  return {
    version: 1,
    settings: state.settings,
    quickPhrases: state.settings.quickPhrases,
    history: state.history,
    personal: cacheData,
  };
}

interface ParseSuccess {
  ok: true;
  data: DataExport;
}

interface ParseError {
  ok: false;
  error: string;
}

export type ParseResult = ParseSuccess | ParseError;

function byteLength(text: string): number {
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(text, 'utf-8');
  }
  return new TextEncoder().encode(text).length;
}

export function parseImport(text: string): ParseResult {
  if (byteLength(text) > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'File too large (max 1 MB)' };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Invalid JSON' };
  }

  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, error: 'Invalid data format' };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.version !== 1) {
    return { ok: false, error: 'Unsupported version' };
  }

  const settings = validateSettings(obj.settings);

  let quickPhrases: string[];
  if (Array.isArray(obj.quickPhrases)) {
    quickPhrases = obj.quickPhrases
      .filter((p): p is string => typeof p === 'string')
      .map((p) => p.trim())
      .filter((p) => p.length > 0 && p.length <= 60)
      .slice(0, 8);
  } else {
    quickPhrases = settings.quickPhrases;
  }

  let history: SpokenLine[];
  if (Array.isArray(obj.history)) {
    history = [];
    for (const item of obj.history as unknown[]) {
      const h = item as { text?: unknown; atMs?: unknown } | null;
      if (
        h !== null &&
        typeof h === 'object' &&
        typeof h.text === 'string' &&
        typeof h.atMs === 'number' &&
        Number.isFinite(h.atMs)
      ) {
        history.push({ text: h.text, atMs: h.atMs });
      }
    }
  } else {
    history = [];
  }

  const personal = obj.personal;
  if (typeof personal !== 'object' || personal === null) {
    return { ok: false, error: 'Missing personal cache data' };
  }

  const p = personal as Record<string, unknown>;
  if (
    !Array.isArray(p.entries) ||
    typeof p.halfLifeMs !== 'number' ||
    !Number.isFinite(p.halfLifeMs)
  ) {
    return { ok: false, error: 'Invalid personal cache format' };
  }

  for (const entry of p.entries as unknown[]) {
    const e = entry as Record<string, unknown> | null;
    if (
      e === null ||
      typeof e !== 'object' ||
      typeof e.candidateId !== 'string' ||
      typeof e.label !== 'string' ||
      typeof e.kind !== 'string' ||
      typeof e.selectedAtMs !== 'number' ||
      !Number.isFinite(e.selectedAtMs)
    ) {
      return { ok: false, error: 'Invalid personal cache entry' };
    }
  }

  const data: DataExport = {
    version: 1,
    settings: { ...settings, quickPhrases },
    quickPhrases,
    history,
    personal: personal as PersonalCacheData,
  };

  return { ok: true, data };
}
