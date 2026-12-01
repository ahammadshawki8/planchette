import { describe, it, expect } from 'vitest';
import { getBoard, boards } from '../../src/boards/index.js';

describe('board registry', () => {
  it('returns spirit board for spirit id', () => {
    const board = getBoard('spirit');
    expect(board.id).toBe('spirit');
  });

  it('falls back to spirit for unknown board id', () => {
    const board = getBoard('unknown-board');
    expect(board.id).toBe('spirit');
  });

  it('all registered boards have unique ids', () => {
    const ids = Object.keys(boards);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });
});
