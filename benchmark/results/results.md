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
| Planchette: letters only | 3.13 | 3.81 | 2.72 | -90% | 100% |
| Planchette: + word cards | 3.18 | 3.62 | 2.69 | -81% | 100% |
| Planchette: + AI phrases | 3.21 | 3.64 | 2.65 | -82% | 100% |

## Answering a partner's question

30 partner questions with an expected short answer (original set). The
same engine with AI phrases, without and with the partner's question as context. Here the user
accepts an AI card that means the same as the expected answer: it holds every content word of the
answer, adds at most three, and adds no negation (so "Water, thanks." answers "water please").

| Condition | Words/min | Activations/char | Scan steps/char | Fewer activations than row-column | Completed |
|---|---|---|---|---|---|
| AI phrases, no partner context | 5.39 | 2.08 | 1.34 | -4% | 100% |
| AI phrases + partner question | 5.84 | 1.86 | 1.26 | 7% | 100% |

AI phrases come from `openai/gpt-oss-20b` on Groq with the Seance Worker's prompt, requested at
word boundaries only, and every answer is cached in `benchmark/results/llm-cache.json` so the run is
reproducible. Not modelled yet: false or missed activations (noise and recovery cost).
