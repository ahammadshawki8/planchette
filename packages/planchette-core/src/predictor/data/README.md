# N-gram Model Build Script Contract

This directory holds the compiled n-gram model artifact consumed at runtime by `NgramModel.ts`.

---

## Build script: `scripts/train-ngram.mjs`

The script is not committed in this directory. It lives at
`packages/planchette-core/scripts/train-ngram.mjs` and is run offline to produce the
artifact.

### Accepted flags

| Flag              | Type    | Default                                                   | Description                                              |
| ----------------- | ------- | --------------------------------------------------------- | -------------------------------------------------------- |
| `--corpus <path>` | string  | required                                                  | Path to a plain UTF-8 text file used as training data.   |
| `--order <n>`     | integer | `5`                                                       | N-gram order. Order 5 means contexts up to 4 characters. |
| `--out <path>`    | string  | `packages/planchette-core/src/predictor/data/ngram5.json` | Output file path for the serialized model artifact.      |

### Input format

A single plain UTF-8 text file. The script lowercases the entire corpus and strips any
character outside the default alphabet (a-z, space, newline) before counting.

Recommended corpora (see the project plan, section 8):

- COMM2 (1,506 communications), CC BY 4.0
- Turk dialogues (1,419 dialogues), CC BY 4.0
- Imagine (about 6,100 communications), CC BY 4.0

Concatenate the files into one before passing to `--corpus`.

### Output: NgramModelData schema

The script writes a JSON file conforming to the `NgramModelData` interface in `types.ts`:

```json
{
  "version": 1,
  "order": 5,
  "alphabet": ["a", "b", ..., "z", " ", "\n"],
  "counts": {
    "":    [<28 log-probability numbers as a JSON array>],
    "a":   [<28 log-probability numbers>],
    "th":  [<28 log-probability numbers>],
    ...
  }
}
```

Each key in `counts` is a context string of length 0 to `order - 1`. The value is an array
of log-probabilities (natural log), one per alphabet character in the same order as
`alphabet`. The empty key `""` is the unigram fallback and must always be present.

Values are stored as plain JSON number arrays (not `Float32Array`) for portability. The
runtime converts them on load.

### Size budget

The output file must be 2 MB or less (the project plan, section 15, REQ-2.2). With order 5 and the
default 28-character alphabet, the number of distinct context keys grows with the corpus but
is bounded by `28^4 = 614,656` for 4-character contexts. In practice, only contexts that
appear in the corpus are stored; a 2 MB budget is achievable with pruning (drop contexts with
count below a threshold, e.g. 2).

### Example invocation

```sh
node packages/planchette-core/scripts/train-ngram.mjs \
  --corpus corpus.txt \
  --order 5 \
  --out packages/planchette-core/src/predictor/data/ngram5.json
```
