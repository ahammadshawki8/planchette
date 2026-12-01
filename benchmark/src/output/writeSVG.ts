import { writeFileSync } from 'node:fs';
import type { AblationResult } from '../runner/runAblations.js';

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * A horizontal bar chart of words per minute (brand palette: night background, ember bars,
 * mauve labels), with an accessible title and description.
 */
export function writeSVG(results: readonly AblationResult[], path: string): void {
  const rows = results.filter((r) => r.set === 'main');
  const width = 900;
  const rowH = 56;
  const top = 76;
  const left = 300;
  const right = 90;
  const height = top + rows.length * rowH + 30;
  const max = Math.max(...rows.map((r) => r.metrics.wordsPerMin), 0.1);
  const scale = (width - left - right) / max;

  const bars = rows
    .map((r, i) => {
      const y = top + i * rowH;
      const w = Math.max(2, r.metrics.wordsPerMin * scale);
      const ours = r.metrics.condition.startsWith('Planchette');
      return [
        `<text x="${String(left - 16)}" y="${String(y + 26)}" text-anchor="end" fill="#fcfbfc" font-size="16">${escape(r.metrics.condition)}</text>`,
        `<rect x="${String(left)}" y="${String(y + 8)}" width="${w.toFixed(1)}" height="28" rx="6" fill="${ours ? '#fe7a22' : '#2c212e'}" stroke="${ours ? '#ffa23a' : '#a795a7'}" stroke-width="1"/>`,
        `<text x="${(left + w + 10).toFixed(1)}" y="${String(y + 27)}" fill="#a795a7" font-size="16">${r.metrics.wordsPerMin.toFixed(2)}</text>`,
      ].join('\n  ');
    })
    .join('\n  ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}" role="img" aria-labelledby="t d" font-family="Outfit, Segoe UI, sans-serif">
  <title id="t">Single-switch typing speed: words per minute</title>
  <desc id="d">Simulated single-switch users typing COMM2 messages. ${rows.map((r) => `${r.metrics.condition}: ${r.metrics.wordsPerMin.toFixed(2)} words per minute`).join('. ')}.</desc>
  <rect width="100%" height="100%" rx="16" fill="#08060a"/>
  <text x="28" y="42" fill="#fcfbfc" font-size="22" font-weight="700">Words per minute with one switch</text>
  ${bars}
</svg>
`;
  writeFileSync(path, svg, 'utf8');
}
