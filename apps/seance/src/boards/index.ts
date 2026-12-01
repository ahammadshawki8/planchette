import type { BoardDefinition } from './types.js';
import { spiritBoard } from './spirit.js';

export const boards: Record<string, BoardDefinition> = {
  spirit: spiritBoard,
};

export function getBoard(id: string): BoardDefinition {
  return boards[id] ?? spiritBoard;
}
