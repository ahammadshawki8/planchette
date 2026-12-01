import type { EngineState } from '../engine/types.js';
import type { GhostMood } from './Ghost.js';

export interface GuideTip {
  text: string;
  mood: GhostMood;
}

/** What the guide says right now: the single most useful thing for this moment. */
export function guideTip(state: EngineState): GuideTip {
  const blink = state.settings.inputType === 'blink';
  if (state.input.notice !== null) return { text: state.input.notice, mood: 'alert' };
  if (state.speak.status === 'confirming') {
    return { text: 'Select GOODBYE again and I will say it out loud.', mood: 'alert' };
  }
  if (state.speak.status === 'speaking') {
    return { text: 'Said it. Ready for the next one.', mood: 'speaking' };
  }
  if (state.chooser.phase === 'descending') {
    return { text: 'Narrowed it down. Pick again when yours lights up.', mood: 'thinking' };
  }
  if (!state.firstSelectionDone) {
    return {
      text: blink
        ? 'Blink slowly when what you want lights up.'
        : 'Hold Space for half a second when what you want lights up.',
      mood: 'idle',
    };
  }
  if (state.activeBoard !== 'spirit') {
    return { text: 'Pick where it hurts, how much and how it feels, then SPEAK.', mood: 'idle' };
  }
  if (state.compose.text.trim() === '') {
    return { text: 'Spell a word, or pick a saved phrase on the left.', mood: 'idle' };
  }
  return {
    text: 'Suggestions on the right can finish it. Hold longer to undo.',
    mood: 'idle',
  };
}
