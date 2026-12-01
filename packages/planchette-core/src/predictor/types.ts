// packages/planchette-core/src/predictor/types.ts

// Re-uses CandidateKind and Candidate from core-chooser types.
// predictor/types.ts imports from chooser/types.ts.
import type { Candidate } from '../chooser/types.js';

export type { Candidate };

export interface PredictorContext {
  /** Characters typed since the last word boundary. */
  prefix: string;
  /** The full composition buffer before this word. */
  sentenceSoFar: string;
  /** Last transcribed partner speech; "" if none. */
  partnerUtterance: string;
  /** 0 to 23. */
  hourOfDay: number;
  privacy: boolean;
}

export interface NgramModelData {
  order: number;
  alphabet: string[];
  /**
   * counts[context_key][char_index] = smoothed log-probability.
   * context_key is the last (order-1) chars joined; "" for unigram fallback.
   * Values are stored as Float32Array serialized to plain number arrays in JSON.
   */
  counts: Record<string, number[]>;
  version: number;
}

export interface TrieNode {
  children: Record<string, TrieNode>;
  word: string | null; // non-null at terminal nodes
  unigramCount: number;
  bigramCounts: Record<string, number>; // prevWord -> count
}

export interface PersonalCacheEntry {
  candidateId: string;
  label: string;
  kind: string;
  selectedAtMs: number;
}

export interface PersonalCacheData {
  entries: PersonalCacheEntry[]; // circular buffer, max 100
  halfLifeMs: number; // default 86400000 (24 hours)
}

export interface MixtureWeights {
  charWeight: number; // default 0.5
  wordWeight: number; // default 0.3
  phraseWeight: number; // default 0.2
}

export interface Predictor {
  predict(context: PredictorContext): Promise<Candidate[]>;
}

export interface PhraseProvider {
  name: string;
  fetchPhrases(context: PredictorContext): Promise<Candidate[]>;
}

export interface NgramModel {
  /** Returns a probability distribution over alphabet symbols for a given context. */
  query(context: string): Map<string, number>;
  /** Deserializes from the bundled artifact. Synchronous queries thereafter. */
  load(data: NgramModelData): void;
}

export interface WordModel {
  query(prefix: string, prevWord: string): Candidate[];
  addPersonalWord(word: string, boostFactor?: number): void;
  load(root: TrieNode): void;
}
