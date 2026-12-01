import type { BoardDefinition } from './types.js';

export const voodooBoard: BoardDefinition = {
  id: 'voodoo',
  title: 'Pain map',
  description: 'ICU pain map: where, how much, what kind',
  slots: [
    // Body regions
    {
      candidateId: 'body:head',
      label: 'HEAD',
      kind: 'phrase',
      position: { x: 50, y: 12 },
      group: 'body',
    },
    {
      candidateId: 'body:chest',
      label: 'CHEST',
      kind: 'phrase',
      position: { x: 50, y: 30 },
      group: 'body',
    },
    {
      candidateId: 'body:left-arm',
      label: 'LEFT ARM',
      kind: 'phrase',
      position: { x: 26, y: 30 },
      group: 'body',
    },
    {
      candidateId: 'body:right-arm',
      label: 'RIGHT ARM',
      kind: 'phrase',
      position: { x: 74, y: 30 },
      group: 'body',
    },
    {
      candidateId: 'body:abdomen',
      label: 'ABDOMEN',
      kind: 'phrase',
      position: { x: 38, y: 45 },
      group: 'body',
    },
    {
      candidateId: 'body:left-leg',
      label: 'LEFT LEG',
      kind: 'phrase',
      position: { x: 38, y: 60 },
      group: 'body',
    },
    {
      candidateId: 'body:right-leg',
      label: 'RIGHT LEG',
      kind: 'phrase',
      position: { x: 62, y: 60 },
      group: 'body',
    },
    {
      candidateId: 'body:back',
      label: 'BACK',
      kind: 'phrase',
      position: { x: 62, y: 45 },
      group: 'body',
    },
    // Pain levels (0-10 scale)
    {
      candidateId: 'level:0',
      label: '0',
      kind: 'phrase',
      position: { x: 10, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:1',
      label: '1',
      kind: 'phrase',
      position: { x: 18, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:2',
      label: '2',
      kind: 'phrase',
      position: { x: 26, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:3',
      label: '3',
      kind: 'phrase',
      position: { x: 34, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:4',
      label: '4',
      kind: 'phrase',
      position: { x: 42, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:5',
      label: '5',
      kind: 'phrase',
      position: { x: 50, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:6',
      label: '6',
      kind: 'phrase',
      position: { x: 58, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:7',
      label: '7',
      kind: 'phrase',
      position: { x: 66, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:8',
      label: '8',
      kind: 'phrase',
      position: { x: 74, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:9',
      label: '9',
      kind: 'phrase',
      position: { x: 82, y: 75 },
      group: 'level',
    },
    {
      candidateId: 'level:10',
      label: '10',
      kind: 'phrase',
      position: { x: 90, y: 75 },
      group: 'level',
    },
    // Pain kinds
    {
      candidateId: 'kind:sharp',
      label: 'Sharp',
      kind: 'phrase',
      position: { x: 20, y: 90 },
      group: 'kind',
    },
    {
      candidateId: 'kind:dull',
      label: 'Dull',
      kind: 'phrase',
      position: { x: 40, y: 90 },
      group: 'kind',
    },
    {
      candidateId: 'kind:throbbing',
      label: 'Throbbing',
      kind: 'phrase',
      position: { x: 60, y: 90 },
      group: 'kind',
    },
    {
      candidateId: 'kind:burning',
      label: 'Burning',
      kind: 'phrase',
      position: { x: 80, y: 90 },
      group: 'kind',
    },
    // Controls
    {
      candidateId: 'control:BACKSPACE',
      label: 'UNDO',
      kind: 'control',
      position: { x: 10, y: 12 },
    },
    {
      candidateId: 'control:SPEAK',
      label: 'SPEAK',
      kind: 'control',
      position: { x: 90, y: 12 },
    },
  ],
  compose: (selections: string[]): string => {
    const body = selections.find((s) => s.startsWith('body:'));
    const level = selections.find((s) => s.startsWith('level:'));
    const kind = selections.find((s) => s.startsWith('kind:'));

    if (!body) {
      return '';
    }

    const region = body.replace('body:', '').replace(/-/g, ' ');
    let sentence = `My ${region} hurts`;

    if (level) {
      const num = level.replace('level:', '');
      sentence += `, ${num} out of 10`;
    }

    if (kind) {
      const descriptor = kind.replace('kind:', '');
      sentence += `, ${descriptor.toLowerCase()}`;
    }

    sentence += '.';
    return sentence;
  },
};
