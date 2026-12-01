# Planchette Benchmark

Proves that the prediction engine saves effort. A simulated single-switch user types target sentences from public AAC corpora and test sets, counting activations and scan steps.

## Running the Benchmark

```bash
# Install dependencies
npm install

# (Optional) Download COMM2 corpus
npm run fetch-data -w @planchette/benchmark

# Run the benchmark
npm run bench -w @planchette/benchmark
```

Results are written to `benchmark/results/`:

- `results.csv` - Comma-separated metrics
- `results.md` - Markdown table with citation
- `chart.svg` - Bar chart of words per minute

## Test Sets

**Primary:** COMM2 corpus (Keith Vertanen, ASSETS 2013) - 1,506 AAC-like communications. Downloaded on demand, never committed (license unclear).

**Fallback:** 120 original held-out English sentences in `data/test-sentences.ts`.

**Partner context:** 30 question/answer pairs for the partner-context ablation.

## Ablations

| ID           | Char Model                   | Word Model | Phrase Model | Partner Context |
| ------------ | ---------------------------- | ---------- | ------------ | --------------- |
| Alphabetical | Baseline (6x6 grid)          | -          | -            | -               |
| Frequency    | Baseline (frequency-ordered) | -          | -            | -               |
| A1           | Yes                          | No         | No           | No              |
| A2           | Yes                          | Yes        | No           | No              |
| A3           | Yes                          | Yes        | Fake (p=0.6) | No              |
| A4           | Yes                          | Yes        | Fake (p=0.6) | Yes             |

## Metrics

- Activations per character
- Scan steps per character
- Characters per minute (at 1200 ms dwell)
- Words per minute (CPM / 5)
- Keystroke savings vs alphabetical baseline
- Recovery cost (errors * 2)

## Tests

```bash
npm run test -w @planchette/benchmark
```

Includes unit tests, property tests (fast-check), and integration tests.
