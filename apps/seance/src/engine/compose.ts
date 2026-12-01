import type { Candidate } from '@planchette/core';
import type { ComposeState } from './types.js';

export function applyCandidate(state: ComposeState, c: Candidate): ComposeState {
  const undo = [...state.undo, state.text];
  if (undo.length > 50) {
    undo.shift();
  }

  let newText = state.text;

  if (c.kind === 'char') {
    newText = state.text + c.label;
  } else if (c.id === 'control:SPACE') {
    if (!state.text.endsWith(' ')) {
      newText = state.text + ' ';
    }
  } else if (c.id === 'control:BACKSPACE') {
    newText = state.text.slice(0, -1);
  } else if (c.kind === 'word') {
    const lastSpaceIndex = state.text.lastIndexOf(' ');
    const prefix = lastSpaceIndex === -1 ? '' : state.text.slice(0, lastSpaceIndex + 1);
    newText = prefix + c.label + ' ';
  } else if (
    c.kind === 'phrase' ||
    c.id === 'board:yes' ||
    c.id === 'board:no' ||
    c.id.startsWith('quick:')
  ) {
    const lastSpaceIndex = state.text.lastIndexOf(' ');
    let prefix = lastSpaceIndex === -1 ? '' : state.text.slice(0, lastSpaceIndex + 1);
    if (prefix.length > 0 && !prefix.endsWith(' ')) {
      prefix += ' ';
    }
    newText = prefix + c.label + ' ';
  }

  return { text: newText, undo };
}

export function undoCompose(state: ComposeState): ComposeState {
  if (state.undo.length === 0) return state;
  const newUndo = [...state.undo];
  const restored = newUndo.pop()!;
  return { text: restored, undo: newUndo };
}

export function currentPrefix(text: string): string {
  const lastSpaceIndex = text.lastIndexOf(' ');
  if (lastSpaceIndex === -1) return text.toLowerCase();
  return text.slice(lastSpaceIndex + 1).toLowerCase();
}

export function displayText(text: string): string {
  if (text.length === 0) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
