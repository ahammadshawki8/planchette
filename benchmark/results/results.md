# Planchette benchmark results

A simulated single-switch user who knows the target sentence waits until the highlighted group
holds the best next item (a matching AI phrase, else a word card, else the next letter) and
selects it. Planchette rows use the real core chooser, Seance's candidate preparation and
composition rules, and Seance's chooser settings (dwell 1200 ms adapting between 800 and 2400 ms).
Baselines use a fixed 1200 ms dwell. Every selection adds a 400 ms hold. Words per minute counts
five characters as one word.

## Everyday messages

Test set: 100 sentences sampled (seed 42) from COMM2: Keith Vertanen, "A Collection of Conversational AAC-like Communications", ASSETS 2013 (not redistributed; fetched with `npm run fetch-data -w @planchette/benchmark`).

| Condition | Words/min | Activations/char | Scan steps/char | Fewer activations than row-column | Completed |
|---|---|---|---|---|---|
| Row-column scanning (alphabetical) | 1.50 | 2.00 | 6.01 | 0% | 100% |
| Linear scanning (frequency order) | 0.86 | 1.00 | 11.36 | 50% | 100% |
| Planchette: letters only | 3.95 | 2.06 | 2.61 | -3% | 100% |
| Planchette: + word cards | 4.10 | 1.86 | 2.50 | 7% | 100% |
| Planchette: + AI phrases | 4.10 | 1.87 | 2.49 | 7% | 100% |

## With switch noise

The same Planchette setup (letters and word cards) when the switch also fires by accident and
misses presses at the given rate per scan step and per press. The user recovers every accidental
selection with UNDO (a 1.1 s long hold), so every message still comes out exactly right.

| Condition | Words/min | Activations/char | Scan steps/char | Fewer activations than row-column | Completed |
|---|---|---|---|---|---|
| Planchette with 2% false and missed presses | 3.34 | 2.08 | 2.86 | -4% | 100% |
| Planchette with 5% false and missed presses | 2.48 | 2.40 | 3.41 | -20% | 100% |
| Planchette with 10% false and missed presses | 1.34 | 3.35 | 4.95 | -67% | 100% |

## Answering a partner's question

30 partner questions with an expected short answer (original set). The
same engine with AI phrases, without and with the partner's question as context. Here the user
accepts an AI card that means the same as the expected answer: it holds every content word of the
answer, adds at most three, and adds no negation (so "Water, thanks." answers "water please").

| Condition | Words/min | Activations/char | Scan steps/char | Fewer activations than row-column | Completed |
|---|---|---|---|---|---|
| AI phrases, no partner context | 5.13 | 1.29 | 1.73 | 35% | 100% |
| AI phrases + partner question | 6.16 | 1.12 | 1.43 | 44% | 100% |

AI phrases come from `openai/gpt-oss-20b` on Groq with the Seance Worker's prompt, requested at
word boundaries only, and every answer is cached in `benchmark/results/llm-cache.json` so the run is
reproducible.
