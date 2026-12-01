/** What a baseline run reports for one sentence. */
export interface BaselineResult {
  target: string;
  typed: string;
  activations: number;
  scanSteps: number;
  timeMs: number;
}

const GRID = [
  ['a', 'b', 'c', 'd', 'e', 'f'],
  ['g', 'h', 'i', 'j', 'k', 'l'],
  ['m', 'n', 'o', 'p', 'q', 'r'],
  ['s', 't', 'u', 'v', 'w', 'x'],
  ['y', 'z', ' ', 'BACK', '', ''],
];

const DWELL_MS = 1200;
const HOLD_MS = 400;

/**
 * Simulates alphabetical row-column scanning over a 6x6 grid.
 * 2 activations per character (row select + column select).
 * 12 scan steps on average per character (6 for row + 6 for column).
 */
export function typeAlphabetical(target: string): BaselineResult {
  let typed = '';
  let activations = 0;
  let scanSteps = 0;

  for (const targetChar of target) {
    const ch = targetChar === ' ' ? ' ' : targetChar.toLowerCase();

    // Find the character in the grid
    let rowIndex = -1;
    let colIndex = -1;
    for (let r = 0; r < GRID.length; r++) {
      const row = GRID[r];
      if (row === undefined) continue;
      for (let c = 0; c < row.length; c++) {
        if (row[c] === ch) {
          rowIndex = r;
          colIndex = c;
          break;
        }
      }
      if (rowIndex !== -1) break;
    }

    if (rowIndex === -1 || colIndex === -1) {
      // Character not in grid; skip it
      continue;
    }

    // Scan rows until we reach the target row
    scanSteps += rowIndex + 1;
    activations++; // Select the row

    // Scan columns until we reach the target column
    scanSteps += colIndex + 1;
    activations++; // Select the column

    typed += ch;
  }

  const timeMs = scanSteps * DWELL_MS + activations * HOLD_MS;
  return { target, typed, activations, scanSteps, timeMs };
}
