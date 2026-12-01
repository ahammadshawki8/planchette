import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  buildTrieFromCorpus,
  MixturePredictor,
  NgramModel,
  NullPhraseProvider,
  PersonalCache,
  trainNgramModel,
  WordModel,
  type Candidate,
  type PhraseProvider,
  type Predictor,
} from '@planchette/core';
import { SEANCE_CONFIG } from '../src/runner/runAblations.js';
import {
  nextTargetId,
  normalizeText,
  sameIntent,
  SimulatedUser,
} from '../src/user/SimulatedUser.js';
import { typeAlphabetical } from '../src/baselines/AlphabeticalBaseline.js';

const CORPUS = 'i want water\nplease help me\nthank you\nwhere is my family\n';

function predictor(phrases: PhraseProvider = new NullPhraseProvider()): Predictor {
  const ngram = new NgramModel();
  ngram.load(trainNgramModel(CORPUS, 5));
  const word = new WordModel();
  word.load(buildTrieFromCorpus(CORPUS));
  return new MixturePredictor(ngram, word, phrases, new PersonalCache(), {
    charWeight: 0.5,
    wordWeight: 0.3,
    phraseWeight: 0.2,
  });
}

const targetArb = fc
  .array(
    fc.string({
      unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'),
      minLength: 1,
      maxLength: 6,
    }),
    {
      minLength: 1,
      maxLength: 3,
    },
  )
  .map((words) => words.join(' '));

describe('normalizeText', () => {
  it('keeps lowercase letters and single spaces only', () => {
    expect(normalizeText("I'll  have WATER, please.")).toBe('i ll have water please ');
  });
});

describe('sameIntent', () => {
  it('accepts a reply that says the same thing politely, rejects a different or negated one', () => {
    expect(sameIntent('Water, thanks.', 'water please')).toBe(true);
    expect(sameIntent('Just water, thank you.', 'water please')).toBe(true);
    expect(sameIntent('Tea, please.', 'water please')).toBe(false);
    expect(sameIntent('No water, thanks.', 'water please')).toBe(false);
    expect(sameIntent('Yes, please.', 'yes please')).toBe(true);
    expect(sameIntent('Please', 'yes please')).toBe(false);
  });
});

describe('nextTargetId', () => {
  const none = new Map<string, Candidate>();
  it('types letters, then SPACE, and repairs with BACK', () => {
    expect(nextTargetId('', 'hi you', none)).toBe('char:h');
    expect(nextTargetId('hi', 'hi you', none)).toBe('control:SPACE');
    expect(nextTargetId('hx', 'hi you', none)).toBe('control:BACKSPACE');
    expect(nextTargetId('hi you', 'hi you', none)).toBeNull();
  });

  it('prefers a matching phrase at a word boundary, then a word card', () => {
    const board = new Map<string, Candidate>([
      ['phrase:0', { id: 'phrase:0', kind: 'phrase', label: 'Water, please.', score: 0.2 }],
      ['word:water', { id: 'word:water', kind: 'word', label: 'water', score: 0.2 }],
    ]);
    expect(nextTargetId('', 'water please', board)).toBe('phrase:0');
    expect(nextTargetId('w', 'water please', board)).toBe('word:water');
  });
});

describe('Property: P-BM-1 (the simulated user types exactly the target)', () => {
  it('finishes every target made of a to z and spaces', async () => {
    const user = new SimulatedUser(predictor(), SEANCE_CONFIG);
    await fc.assert(
      fc.asyncProperty(targetArb, async (target) => {
        const r = await user.typeTarget(target);
        expect(r.completed).toBe(true);
        expect(r.typed).toBe(target);
      }),
      { numRuns: 25 },
    );
  });
});

describe('Property: P-BM-2 (at least one activation per word)', () => {
  it('never finishes a sentence with fewer selections than words', async () => {
    const user = new SimulatedUser(predictor(), SEANCE_CONFIG);
    await fc.assert(
      fc.asyncProperty(targetArb, async (target) => {
        const r = await user.typeTarget(target);
        expect(r.activations).toBeGreaterThanOrEqual(target.split(' ').length);
      }),
      { numRuns: 25 },
    );
  });
});

describe('Property: P-BM-3 (deterministic)', () => {
  it('gives identical counts for the same target', async () => {
    await fc.assert(
      fc.asyncProperty(targetArb, async (target) => {
        const a = await new SimulatedUser(predictor(), SEANCE_CONFIG).typeTarget(target);
        const b = await new SimulatedUser(predictor(), SEANCE_CONFIG).typeTarget(target);
        expect(b).toEqual(a);
      }),
      { numRuns: 15 },
    );
  });
});

describe('phrase model', () => {
  it('a correct phrase card lets the user say the whole answer in one selection', async () => {
    const phrases: PhraseProvider = {
      name: 'fixed',
      fetchPhrases: () =>
        Promise.resolve([{ id: 'phrase:0', kind: 'phrase', label: 'Water please', score: 1 }]),
    };
    const withPhrase = await new SimulatedUser(predictor(phrases), SEANCE_CONFIG).typeTarget(
      'water please',
    );
    const without = await new SimulatedUser(predictor(), SEANCE_CONFIG).typeTarget('water please');
    expect(withPhrase.completed).toBe(true);
    expect(withPhrase.wordOrPhraseSelections).toBeGreaterThanOrEqual(1);
    expect(withPhrase.timeMs).toBeLessThan(without.timeMs);
  });
});

describe('Property: P-BM-5 (row-column baseline)', () => {
  it('uses exactly 2 activations per character', () => {
    fc.assert(
      fc.property(targetArb, (target) => {
        expect(typeAlphabetical(target).activations).toBe(2 * target.length);
      }),
    );
  });
});
