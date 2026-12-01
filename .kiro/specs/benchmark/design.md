# Benchmark Design

## Overview

The benchmark proves that the prediction engine saves effort. A simulated single-switch user types target sentences from public AAC corpora and test sets, counting activations and scan steps. Baselines and ablations isolate the contribution of each model component.

## Simulated User Algorithm

```
Input: target sentence, candidate distribution function, chooser config
Output: activations, scan steps, time, errors recovered

1. Initialize chooser state with candidates from the predictor
2. Set typed = ""
3. While typed != target:
   a. Determine the best next item:
      - If the next word in target is offered as a word candidate, choose it
      - Else if the next character is offered, choose it
      - Else if typed has a trailing error, choose BACKSPACE
      - Else choose SPACE if the next target character is space
   b. Run chooser transition(state, DWELL_TICK) until the highlighted group
      contains the best next item
   c. Count scan steps (each DWELL_TICK)
   d. Run transition(state, SELECT)
   e. Count activations (each SELECT)
   f. If noise injected a false activation, run transition(state, UNDO) and count recovery cost
   g. If the chosen candidate is a word, append it + space to typed
   h. If it is a char, append it to typed
   i. If it is SPACE, append space
   j. If it is BACKSPACE, remove the last char from typed
   k. Update candidates from the predictor with the new typed prefix
4. Return metrics
```

## Baseline Algorithms

### Alphabetical Row-Column Scanning

```
Grid layout (6x6):
 a b c d e f
 g h i j k l
 m n o p q r
 s t u v w x
 y z SPACE BACK . (unused)

1. Scan rows (6 steps for a full cycle)
2. User selects the row containing the target character (1 activation)
3. Scan columns in that row (6 steps)
4. User selects the target character (1 activation)
5. Total per character: 2 activations, 12 scan steps on average
```

### Frequency-Ordered Linear Scanning

```
Order: e t a o i n s h r d l c u m w f g y p b v k j x q z space back

1. Scan through the list in order (28 steps for a full cycle)
2. User selects the target character when highlighted (1 activation)
3. Average: 1 activation, 14 scan steps (half cycle) per character
```

## Metrics

| Metric                    | Formula                                                                           |
| ------------------------- | --------------------------------------------------------------------------------- |
| Activations per character | total_activations / len(target)                                                   |
| Scan steps per character  | total_scan_steps / len(target)                                                    |
| Characters per minute     | 60000 / (avg_scan_steps_per_char * dwell_ms + avg_activations_per_char * hold_ms) |
| Words per minute          | characters_per_minute / 5 (standard WPM)                                          |
| Keystroke savings         | 1 - (activations / baseline_activations)                                          |
| Recovery cost             | undo_activations + reselection_activations                                        |

## Noise Model

```
Inject noise at a configurable rate (0, 2, 5, 10 percent):
- False activation: before the intended select, trigger an extra SELECT with probability p_false
- Missed activation: skip the intended select with probability p_missed

When a false activation occurs:
1. The chooser selects the wrong group
2. The simulated user detects the error (typed != target prefix)
3. The user triggers UNDO (long hold, counts as 1 activation)
4. The user re-scans and re-selects (additional scan steps + 1 activation)

When a missed activation occurs:
1. The chooser cycles past the target group
2. The user waits for the next cycle (additional scan steps)
3. The dwell increases by missedCycleBoostMs (adaptive dwell)
```

## Ablation Configurations

| ID  | Char Model | Word Model | Phrase Model | Partner Context |
| --- | ---------- | ---------- | ------------ | --------------- |
| A1  | Yes        | No         | No           | No              |
| A2  | Yes        | Yes        | No           | No              |
| A3  | Yes        | Yes        | Fake (p=0.6) | No              |
| A4  | Yes        | Yes        | Fake (p=0.6) | Yes (Q/A pairs) |

Fake phrase provider: returns the correct next sentence with probability p (seeded), else returns [].

## Output Formats

### CSV (results.csv)

```
condition,activations_per_char,scan_steps_per_char,chars_per_min,words_per_min,keystroke_savings,recovery_cost
Alphabetical,2.0,12.0,3.5,0.7,0.0,0.0
Frequency,1.0,14.0,3.2,0.64,0.5,0.0
Char only,0.8,10.0,4.0,0.8,0.6,0.0
...
```

### Markdown Table (results.md)

```markdown
# Benchmark Results

Test set: COMM2 corpus (200 sentences, seeded sample)
Citation: Keith Vertanen, "A Collection of Conversational AAC-like Communications", ASSETS 2013

| Condition    | Activations/char | Scan steps/char | CPM | WPM | Keystroke Savings | Recovery Cost |
| ------------ | ---------------- | --------------- | --- | --- | ----------------- | ------------- |
| Alphabetical | 2.0              | 12.0            | 3.5 | 0.7 | 0%                | 0             |
| ...          |
```

### SVG Chart (chart.svg)

Hand-built SVG bar chart:

- Background: #08060a (dark)
- Bars: #fe7a22 (ember)
- Labels: #a795a7 (mauve)
- Font: Outfit, system sans fallback
- Y-axis: Words per minute (0 to max + 1)
- X-axis: Condition labels
- Accessible: `<title>` and `<desc>` elements

## Correctness Properties (Property Tests)

### P-BM-1: Simulated User Produces Exact Target

**Property:** For any target string made of a-z and spaces, the simulated user produces exactly that target (no extra or missing characters).

**Arbitraries:** `fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz '), minLength: 1, maxLength: 50 })`

### P-BM-2: Activations Lower Bound

**Property:** For any target, activations >= number of words in the target (at minimum, one activation per word when the predictor offers the exact word every time).

**Arbitraries:** Same as P-BM-1

### P-BM-3: Determinism

**Property:** For any target and seed, two runs produce identical metrics.

**Arbitraries:** target string, seed integer

### P-BM-4: No Step Cap Exceeded

**Property:** For any target, the simulated user finishes within 10,000 steps (safety cap to detect infinite loops).

**Arbitraries:** Same as P-BM-1

### P-BM-5: Baseline Metrics Are Correct

**Property:** Alphabetical baseline always uses exactly 2 activations per character.

**Arbitraries:** target string (a-z only, no spaces)

### P-BM-6: Noise Injection Is Deterministic

**Property:** For any target, noise rate and seed, the injected noise pattern is identical across runs.

**Arbitraries:** target string, noise rate (0 to 0.1), seed integer

## Implementation Notes

- All random sampling uses a seeded PRNG (a simple LCG or Math.seedrandom equivalent).
- Unit tests must not depend on the COMM2 file; they use small synthetic targets.
- The benchmark script downloads COMM2 only when missing (fetch to benchmark/data/external/comm2.txt).
- The simulated user reuses the real core chooser (partition, transition) and the real predictor models, so the benchmark measures the actual system.
- When prepareCandidates is imported from apps/seance, verify it builds; if not, reimplement identically and test equivalence.
