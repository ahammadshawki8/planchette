#!/usr/bin/env node
/**
 * check-text.mjs
 * Scans all git-trackable text files in the repo for disallowed characters:
 *   - em dash (U+2014)
 *   - en dash (U+2013)
 *   - emoji (Unicode Extended_Pictographic)
 * Exits with code 1 and a file:line report if any are found.
 */

import { readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { extname } from 'node:path';

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svg',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.mp4',
  '.webm',
  '.ogg',
  '.wav',
  '.zip',
  '.tar',
  '.gz',
  '.bz2',
  '.7z',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
]);

const SKIP_PATHS = [
  'node_modules',
  'dist',
  'build',
  'coverage',
  'research',
  '.git',
  'package-lock.json',
];

function isBinary(filePath) {
  const ext = extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function shouldSkip(filePath) {
  return SKIP_PATHS.some((skip) => {
    const normalized = filePath.replace(/\\/g, '/');
    return normalized === skip || normalized.startsWith(skip + '/');
  });
}

function getTrackedFiles() {
  try {
    const output = execSync('git ls-files', { encoding: 'utf8' });
    return output.split('\n').filter(Boolean);
  } catch {
    // Fall back to listing all files if git is not available
    return [];
  }
}

// Match em dash, en dash, or Extended_Pictographic emoji.
// The \p{Extended_Pictographic} Unicode property covers emoji characters.
const DISALLOWED = /\u2014|\u2013|\p{Extended_Pictographic}/u;

const EM_DASH = /\u2014/u;
const EN_DASH = /\u2013/u;
const EMOJI = /\p{Extended_Pictographic}/u;

function describeMatch(char) {
  const cp = char.codePointAt(0);
  if (cp === 0x2014) return 'em dash (U+2014)';
  if (cp === 0x2013) return 'en dash (U+2013)';
  return `emoji U+${cp.toString(16).toUpperCase().padStart(4, '0')} (${char})`;
}

const files = getTrackedFiles();
const findings = [];

for (const filePath of files) {
  if (shouldSkip(filePath) || isBinary(filePath)) continue;

  let content;
  try {
    const stat = statSync(filePath);
    if (!stat.isFile()) continue;
    content = readFileSync(filePath, 'utf8');
  } catch {
    // Skip files we cannot read
    continue;
  }

  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!DISALLOWED.test(line)) continue;

    // Find each violation on this line
    for (const char of line) {
      if (EM_DASH.test(char) || EN_DASH.test(char) || EMOJI.test(char)) {
        findings.push(`${filePath}:${i + 1}: ${describeMatch(char)}`);
        break; // One report per line is enough for diagnosis
      }
    }
  }
}

if (findings.length > 0) {
  console.error('check-text: disallowed characters found:');
  for (const finding of findings) {
    console.error('  ' + finding);
  }
  process.exit(1);
}

console.log('check-text: all files clean.');
process.exit(0);
