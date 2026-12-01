# Benchmark Requirements (EARS)

## REQ-BM-1: Primary Test Set

**Where** COMM2 corpus is available,
**When** the benchmark runs,
**The system shall** load http://aactext.org/comm2/comm2/comm2.txt into benchmark/data/external/comm2.txt,
**And shall** select a seeded random sample of 200 lines,
**And shall** normalize each line to lowercase a-z and spaces for typing.

## REQ-BM-2: Fallback Test Set

**Where** COMM2 is not downloaded,
**When** the benchmark runs,
**The system shall** use 120 original held-out English sentences from benchmark/data/test-sentences.ts,
**And shall** ensure no sentence contains emojis, em dashes, or en dashes,
**And shall** ensure each sentence is 3 to 12 words in the voice of a person using AAC.

## REQ-BM-3: Partner Context Set

**The system shall** provide 30 short partner-question/answer pairs in benchmark/data/test-sentences.ts for the partner-context ablation.

## REQ-BM-4: Simulated User Selection

**When** the simulated user types a target sentence,
**The system shall** at each step build the candidate distribution via the same prepareCandidates rules as apps/seance,
**And shall** run partition/transition with DWELL_TICK and SELECT events from the real core chooser,
**And shall** select the highlighted group only when it contains the best next item toward the target,
**Where** the best next item is the whole next word if offered, else the next letter, SPACE, or BACK to fix errors.

## REQ-BM-5: Baselines

**The system shall** implement alphabetical row-column scanning over a 6x6 grid (letters, space, back),
**And shall** implement frequency-ordered linear scanning,
**And shall** report the same metrics as the main predictor (activations, scan steps, time).

## REQ-BM-6: Ablations

**The system shall** run ablations with:

- char model only
- char + word model
- char + word + phrases from a fake phrase provider that returns the correct reply with configurable probability p (default 0.6, seeded)
- char + word + phrases + partner context (using the 30 Q/A pairs)

## REQ-BM-7: Noise Injection

**The system shall** inject false activations and missed activations at rates 0, 2, 5, and 10 percent (seeded),
**And shall** allow the simulated user to notice errors and undo them,
**And shall** report recovery cost.

## REQ-BM-8: Metrics

**The system shall** report:

- activations per character
- scan steps per character
- characters per minute at the default dwell (1200 ms)
- words per minute at the default dwell
- keystroke savings vs the alphabetical baseline
- recovery cost (activations spent on UNDO + reselection)

## REQ-BM-9: Output Formats

**When** the benchmark completes,
**The system shall** write benchmark/results/results.csv (comma-separated),
**And shall** write benchmark/results/results.md (markdown table),
**And shall** write benchmark/results/chart.svg (bar chart of words per minute, dark background #08060a, ember #fe7a22 bars, mauve #a795a7 labels, Outfit/system sans font, accessible title and desc).

## REQ-BM-10: Determinism

**The system shall** use seeded RNG for all random sampling, noise injection, and phrase provider simulation,
**And shall** produce identical results for the same seed.

## REQ-BM-11: Performance

**The system shall** complete the full benchmark run in under 2 minutes on Node 20+ on Windows.

## REQ-BM-12: License Compliance

**The system shall** never commit COMM2 corpus data into the repository,
**And shall** cite Keith Vertanen, "A Collection of Conversational AAC-like Communications", ASSETS 2013 in the results markdown.
