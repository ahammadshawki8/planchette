import type { BoardDefinition } from './types.js';
import { spiritBoard } from './spirit.js';
import { voodooBoard } from './voodoo.js';

export const boards: Record<string, BoardDefinition> = {
  spirit: spiritBoard,
  voodoo: voodooBoard,
};

export function getBoard(id: string): BoardDefinition {
  return boards[id] ?? spiritBoard;
}
