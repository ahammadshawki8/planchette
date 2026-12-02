import type { Candidate, ChooserState } from '@planchette/core';

export type InputType = 'keyboard' | 'blink';

export interface Settings {
  version: 1;
  dwellMs: number;
  inputType: InputType;
  switchKey: string;
  voiceURI: string | null;
  speechRate: number;
  calmMode: boolean;
  privacyMode: boolean;
  /** Quiet background ambience (eerie normally, a soft pad in calm mode). */
  ambientSound: boolean;
  /** Wisp's humming voice while it talks in the tour. */
  guideVoice: boolean;
  quickPhrases: string[];
  setupDone: boolean;
}

export interface ComposeState {
  text: string;
  undo: string[];
}

export type SpeakStatus = 'idle' | 'confirming' | 'speaking';

export interface SpokenLine {
  text: string;
  atMs: number;
}

export interface EngineState {
  chooser: ChooserState;
  candidates: ReadonlyMap<string, Candidate>;
  compose: ComposeState;
  speak: { status: SpeakStatus; banner: string | null };
  history: SpokenLine[];
  settings: Settings;
  input: { active: InputType; notice: string | null };
  tour: { running: boolean; caption: string | null };
  firstSelectionDone: boolean;
  storageAvailable: boolean;
  /** Polite live-region text for the last applied candidate; seq changes on every announcement. */
  announcement: { text: string; seq: number } | null;
  /** Last transcribed partner speech; "" if none. */
  partnerUtterance: string;
  /** Active board ID; default "spirit". */
  activeBoard: string;
  /** Accumulated selection IDs for custom boards; cleared on speak. */
  boardSelections: string[];
}
