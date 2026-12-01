// apps/possession/backend/src/util/paths.ts

import { isAbsolute, relative, resolve } from 'node:path';

export class ForbiddenPathError extends Error {
  constructor(path: string) {
    super(`Path not allowed: ${path}`);
    this.name = 'ForbiddenPathError';
  }
}

/**
 * Validate that a project path is within the configured allow-list.
 * Throws ForbiddenPathError if the path is outside all allowed roots.
 */
export function validateProjectPath(projectPath: string, allowedRoots: string[]): void {
  if (allowedRoots.length === 0) {
    throw new ForbiddenPathError(projectPath);
  }

  const normalized = resolve(projectPath);

  for (const root of allowedRoots) {
    const resolvedRoot = resolve(root);
    // The root itself or something inside it; a sibling such as <root>-other is not allowed.
    const rel = relative(resolvedRoot, normalized);
    if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
      return;
    }
  }

  throw new ForbiddenPathError(projectPath);
}

/**
 * Parse POSSESSION_ROOTS environment variable.
 * Splits on ';' (Windows) or ':' (Unix).
 */
export function parseRootsEnv(env: string | undefined): string[] {
  if (env === undefined || env.trim() === '') {
    return [];
  }

  const separator = process.platform === 'win32' ? ';' : ':';
  return env
    .split(separator)
    .map((root) => root.trim())
    .filter((root) => root !== '');
}
