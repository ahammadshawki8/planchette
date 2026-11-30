import type { Candidate, CandidateGroup } from './types.js';

/**
 * Partitions candidates into k groups with roughly equal probability mass.
 *
 * Steps:
 *   1. Sanitize scores (NaN/negative -> 0).
 *   2. Normalize scores to sum to 1.0 (equal weight when total is 0).
 *   3. Sort descending by score, then ascending by label for a stable tiebreak.
 *   4. Seed each group with one of the top-k candidates, then greedily assign the rest
 *      to the group with the lowest current mass.
 *   5. Sort the resulting groups by descending mass.
 *
 * k is clamped to [1, candidates.length] so no group is ever empty.
 */
export function partition(candidates: Candidate[], k: number): CandidateGroup[] {
  if (candidates.length === 0) {
    return [];
  }

  // Sanitize: treat NaN and negative scores as 0.
  const sanitized = candidates.map((c) => ({
    ...c,
    score: Number.isFinite(c.score) && c.score >= 0 ? c.score : 0,
  }));

  // Normalize.
  const total = sanitized.reduce((sum, c) => sum + c.score, 0);
  const normalized: Candidate[] =
    total === 0
      ? sanitized.map((c) => ({ ...c, score: 1 / sanitized.length }))
      : sanitized.map((c) => ({ ...c, score: c.score / total }));

  // Sort: descending score, then ascending label for stable tiebreak.
  const sorted = [...normalized].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
  });

  // Clamp k.
  const actualK = Math.max(1, Math.min(k, sorted.length));

  // Initialize groups.
  const groups: CandidateGroup[] = Array.from({ length: actualK }, () => ({
    candidates: [],
    mass: 0,
  }));

  // Seed: the top actualK candidates get one group each, so no group can stay empty
  // even when masses are degenerate (all zero, denormal, or extreme ratios).
  sorted.slice(0, actualK).forEach((candidate, i) => {
    const target = groups[i];
    if (target !== undefined) {
      target.candidates.push(candidate);
      target.mass += candidate.score;
    }
  });

  // Greedy assignment: each remaining candidate goes to the group with the lowest mass.
  for (const candidate of sorted.slice(actualK)) {
    let minIndex = 0;
    let minMass = groups[0]?.mass ?? 0;
    for (let i = 1; i < actualK; i++) {
      const gMass = groups[i]?.mass ?? 0;
      if (gMass < minMass) {
        minMass = gMass;
        minIndex = i;
      }
    }
    const target = groups[minIndex];
    if (target !== undefined) {
      target.candidates.push(candidate);
      target.mass += candidate.score;
    }
  }

  // Sort groups by descending mass.
  groups.sort((a, b) => b.mass - a.mass);

  return groups;
}
