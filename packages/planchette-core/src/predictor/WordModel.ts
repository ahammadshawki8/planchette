// packages/planchette-core/src/predictor/WordModel.ts

import type { WordModel as IWordModel, TrieNode } from './types.js';
import type { Candidate } from '../chooser/types.js';

/** Default number of completions returned by query(). */
const DEFAULT_TOP_N = 8;
/** Default mixing weight between bigram and unigram scores. */
const DEFAULT_ALPHA = 0.6;
/** Default personal boost factor. */
const DEFAULT_PERSONAL_BOOST = 2.0;

/**
 * Prefix trie storing unigram and bigram frequency counts.
 *
 * Load once with `load(root)`, then call `query(prefix, prevWord)` to get
 * ranked completions. Personal words can be injected at any time via
 * `addPersonalWord(word, boostFactor)`.
 */
export class WordModel implements IWordModel {
  private root: TrieNode | null = null;
  private totalUnigrams = 0;
  private prevWordCounts = new Map<string, number>();
  /** word -> boost multiplier. */
  private personalLexicon = new Map<string, number>();

  /**
   * Loads the trie from a serialized root node.
   *
   * @param root - Root TrieNode produced by the build script or test helpers.
   */
  load(root: TrieNode): void {
    this.root = root;
    this.totalUnigrams = 0;
    this.prevWordCounts = new Map();
    this.walkCounts(root);
  }

  /**
   * Returns the top-N word completions matching prefix, scored by a blend of
   * bigram and unigram probability.
   *
   * @param prefix   - Zero or more characters of the current word.
   * @param prevWord - The last committed word (for bigram scoring). Pass "" if none.
   */
  query(prefix: string, prevWord: string): Candidate[] {
    if (this.root === null) return [];

    // Traverse to the prefix node.
    let node: TrieNode = this.root;
    for (const ch of prefix.toLowerCase()) {
      const child = node.children[ch];
      if (child === undefined) return [];
      node = child;
    }

    // Collect all terminal descendants.
    const terminals: TrieNode[] = [];
    this.collectTerminals(node, terminals);

    if (terminals.length === 0) return [];

    const prevCount = this.prevWordCounts.get(prevWord) ?? 1;

    const scored = terminals.map((t) => {
      const word = t.word!;
      const unigramScore = this.totalUnigrams > 0 ? t.unigramCount / this.totalUnigrams : 0;
      const bigramRaw = t.bigramCounts[prevWord] ?? 0;
      const bigramScore = bigramRaw / prevCount;
      let rawScore = DEFAULT_ALPHA * bigramScore + (1 - DEFAULT_ALPHA) * unigramScore;

      // Apply personal boost.
      const boost = this.personalLexicon.get(word);
      if (boost !== undefined) {
        rawScore *= boost;
      }

      return { word, rawScore };
    });

    // Sort descending by score.
    scored.sort((a, b) => b.rawScore - a.rawScore);

    return scored.slice(0, DEFAULT_TOP_N).map(({ word, rawScore }) => ({
      id: `word:${word}`,
      label: word,
      kind: 'word' as const,
      score: rawScore,
    }));
  }

  /**
   * Inserts a personal word into the trie (or updates its boost factor).
   * Takes effect immediately on the next query.
   *
   * @param word        - Word to add or update.
   * @param boostFactor - Multiplier applied to the raw score (default 2.0).
   */
  addPersonalWord(word: string, boostFactor = DEFAULT_PERSONAL_BOOST): void {
    this.personalLexicon.set(word.toLowerCase(), boostFactor);
    if (this.root === null) return;
    this.insertWord(this.root, word.toLowerCase(), 1, {});
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private walkCounts(node: TrieNode): void {
    if (node.word !== null) {
      this.totalUnigrams += node.unigramCount;
      for (const [prevWord, count] of Object.entries(node.bigramCounts)) {
        this.prevWordCounts.set(prevWord, (this.prevWordCounts.get(prevWord) ?? 0) + count);
      }
    }
    for (const child of Object.values(node.children)) {
      this.walkCounts(child);
    }
  }

  private collectTerminals(node: TrieNode, out: TrieNode[]): void {
    if (node.word !== null) out.push(node);
    for (const child of Object.values(node.children)) {
      this.collectTerminals(child, out);
    }
  }

  private insertWord(
    root: TrieNode,
    word: string,
    unigramCount: number,
    bigramCounts: Record<string, number>,
  ): void {
    let node = root;
    for (const ch of word) {
      if (node.children[ch] === undefined) {
        node.children[ch] = {
          children: {},
          word: null,
          unigramCount: 0,
          bigramCounts: {},
        };
      }
      node = node.children[ch]!;
    }
    if (node.word === null) {
      // New word: set counts.
      node.word = word;
      node.unigramCount = unigramCount;
      node.bigramCounts = { ...bigramCounts };
      this.totalUnigrams += unigramCount;
    }
    // If word already exists, leave counts unchanged (the personal boost
    // is tracked in personalLexicon separately).
  }
}

// ---------------------------------------------------------------------------
// Build-time helper: build a TrieNode from a word frequency map.
// Used in tests; not part of the runtime bundle.
// ---------------------------------------------------------------------------

/**
 * Builds a TrieNode trie from a plain-text corpus.
 *
 * @param corpus - Plain text from which words are extracted.
 */
export function buildTrieFromCorpus(corpus: string): TrieNode {
  const root = emptyNode();

  const words = corpus
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);

  // Count unigrams and bigrams.
  const unigramCounts = new Map<string, number>();
  const bigramCounts = new Map<string, Map<string, number>>();

  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    unigramCounts.set(w, (unigramCounts.get(w) ?? 0) + 1);
    if (i > 0) {
      const prev = words[i - 1]!;
      if (!bigramCounts.has(w)) bigramCounts.set(w, new Map());
      bigramCounts.get(w)!.set(prev, (bigramCounts.get(w)!.get(prev) ?? 0) + 1);
    }
  }

  for (const [word, count] of unigramCounts) {
    const bigrams: Record<string, number> = {};
    const bMap = bigramCounts.get(word);
    if (bMap) {
      for (const [prev, cnt] of bMap) bigrams[prev] = cnt;
    }
    insertIntoTrie(root, word, count, bigrams);
  }

  return root;
}

function emptyNode(): TrieNode {
  return { children: {}, word: null, unigramCount: 0, bigramCounts: {} };
}

function insertIntoTrie(
  root: TrieNode,
  word: string,
  unigramCount: number,
  bigramCounts: Record<string, number>,
): void {
  let node = root;
  for (const ch of word) {
    if (node.children[ch] === undefined) {
      node.children[ch] = emptyNode();
    }
    node = node.children[ch]!;
  }
  node.word = word;
  node.unigramCount = unigramCount;
  node.bigramCounts = bigramCounts;
}
