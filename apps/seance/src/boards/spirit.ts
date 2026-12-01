import type { BoardDefinition } from './types.js';

export const spiritBoard: BoardDefinition = {
  id: 'spirit',
  title: 'Spirit board',
  description: 'Letter-by-letter scanning with AI prediction',
  slots: [],
  compose: (selections: string[]): string => {
    return selections.join('');
  },
};
