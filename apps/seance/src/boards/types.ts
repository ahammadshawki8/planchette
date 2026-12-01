export interface Slot {
  candidateId: string;
  label: string;
  kind: 'char' | 'control' | 'word' | 'phrase';
  position: { x: number; y: number };
  group?: string;
}

export interface BoardDefinition {
  id: string;
  title: string;
  description: string;
  slots: Slot[];
  compose: (selections: string[]) => string;
  defaultScores?: Record<string, number>;
}
