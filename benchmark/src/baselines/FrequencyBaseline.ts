import type { BaselineResult } from './AlphabeticalBaseline.js';

// Frequency order: e t a o i n s h r d l c u m w f g y p b v k j x q z space back
const FREQUENCY_ORDER = [
  'e',
  't',
  'a',
  'o',
  'i',
  'n',
  's',
  'h',
  'r',
  'd',
  'l',
  'c',
  'u',
  'm',
  'w',
  'f',
  'g',
  'y',
  'p',
  'b',
  'v',
  'k',
  'j',
  'x',
  'q',
  'z',
  ' ',
  'BACK',
];

const DWELL_MS = 1200;
const HOLD_MS = 400;

/**
 * Simulates frequency-ordered linear scanning.
 * 1 activation per character.
 * Average 14 scan steps per character (half cycle through 28 items).
 */
export function typeFrequency(target: string): BaselineResult {
  let typed = '';
  let activations = 0;
  let scanSteps = 0;

  for (const targetChar of target) {
    const ch = targetChar === ' ' ? ' ' : targetChar.toLowerCase();

    const index = FREQUENCY_ORDER.indexOf(ch);
    if (index === -1) {
      // Character not in frequency order; skip it
      continue;
    }

    // Scan until we reach the target character
    scanSteps += index + 1;
    activations++;

    typed += ch;
  }

  const timeMs = scanSteps * DWELL_MS + activations * HOLD_MS;
  return { target, typed, activations, scanSteps, timeMs };
}
