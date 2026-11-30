---
inclusion: always
---

# Writing style

These rules apply to every text surface: source code comments, UI copy, docs, commit messages,
the README, the Devpost description, and video captions.

`npm run check:text` enforces the character rules automatically. It scans all git-tracked text
files and exits with code 1 if it finds violations. It runs as part of `npm run check` and as an
agent hook on file save.

## Character rules (enforced by check-text)

- No em dash (U+2014). Use a colon, comma, hyphen, or a new sentence instead.
- No en dash (U+2013). Use a hyphen for ranges (e.g. "8 to 10 wpm", not "8-10 wpm" if the hyphen
  is meant as a range). Write "to" for ranges in prose.
- No emoji characters anywhere. Use Lucide line icons in the UI; use plain ASCII in text.
- ASCII punctuation only in prose and copy.

## Commit messages

- Imperative mood, plain English, no agent names.
- Good: `Add blink signal adapter with calibration`
- Bad: `feat(core): added blink adapter -- refactored calibration + tests (Claude)`
- Never add `Co-authored-by`, `Generated with`, or any agent trailer.
- Branch names and tags also contain no agent names.

## UI copy rules

- Warm, plain, and respectful. The spirit-board framing is for the story and the landing screen.
  Patient-facing messages are calm and neutral.
- No medical claims. Write "communication aid", not "medical device" or "clinical tool".
- Do not describe the product as "powered by AI" in patient-facing copy. It is a prediction engine.
- Quick-phrase labels are literal and unambiguous: "I need water", "I am in pain", not "Water" or
  "Pain level".
- Confirmation prompts use the word "confirm" or show a explicit YES/NO choice. Never auto-proceed.
- Calm mode copy: shorter, no decorative punctuation.

## Code comments

- Write comments for why, not what. Skip comments that restate the type or the function name.
- Prefer a short JSDoc on exported functions in `planchette-core` (param, return, throws if
  relevant).
- No TODO comments that name an agent or a person. Use `// TODO(tier-N):` to tag deferred work.

## Docs

- Only these doc files exist: `Plan.md`, `README.md`, `LICENSE`, files under `.kiro/`, and inline
  code comments.
- Do not create summary, changelog, or "what I did" files after tasks.
- Progress goes in Plan.md Section 21 only.
