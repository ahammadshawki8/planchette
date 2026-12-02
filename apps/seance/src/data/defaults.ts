import type { Settings } from '../engine/types.js';

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  dwellMs: 1200,
  inputType: 'keyboard',
  switchKey: ' ',
  voiceURI: null,
  speechRate: 1.0,
  calmMode: false,
  privacyMode: false,
  ambientSound: true,
  guideVoice: true,
  quickPhrases: [
    'I want water',
    'I am in pain',
    'I need the toilet',
    'Please adjust my position',
    'Please call the nurse',
    'I love you',
  ],
  setupDone: false,
};
