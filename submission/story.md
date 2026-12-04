# Planchette: where every blink becomes a conversation

**Planchette lets a person who can only blink, press one key, or trigger one sensor hold a real conversation, at up to four times the speed of a classic scanning board, in any browser, for free.**

Planchette is a spirit board for the living. Letters, words and whole sentences sit on a glowing board, and a prediction engine moves the planchette toward what the person most likely means. One held blink, read by Google MediaPipe from a plain laptop camera, picks a letter, a word or a full answer. When a partner asks a question, Whisper on Groq hears it and the board offers answers to that question. Under it is an open-source skeleton for any single-signal interface, and a second app built on the same skeleton, Possession, lets a person who can only blink write code with the Kiro agent.

![Planchette poster: a woman in a headrest chair, a speech bubble saying I want water, and the tagline Where Every Blink Becomes a Conversation](https://ahammadshawki8.github.io/panaroma/files/e218ce6e-584e-4bac-871f-3cb061f58519.png)

_Planchette, Kiroween 2026, Skeleton Crew._

- **Demo video (under 3 minutes):** [youtu.be/YTnhWODeVjg](https://youtu.be/YTnhWODeVjg)
- **Live app (Seance):** [planchette.planchette-seance.workers.dev](https://planchette.planchette-seance.workers.dev)
- **Code (MIT):** [github.com/ahammadshawki8/planchette](https://github.com/ahammadshawki8/planchette)
- **Kiro Crew app (Possession):** [apps/possession](https://github.com/ahammadshawki8/planchette/tree/main/apps/possession)
- **Built with:** Kiro specs, steering, hooks, a custom agent, a Kiro power, MCP, Kiro CLI over the Agent Client Protocol, and Kiro Crew
- **Entered in:** Skeleton Crew, with the Kiro Crew App, Best Student and Best Demo bonuses

> **Try it in 60 seconds, no login needed**
>
> 1. Open the [live app](https://planchette.planchette-seance.workers.dev) in Chrome or Edge on a computer.
> 2. Choose **Keyboard** in setup. Space is your one switch.
> 3. Let Wisp, the little ghost, show you around. The last step can run a self-playing demo.
> 4. Press **Listen**, ask out loud "What do you need right now?", then hold Space for half a second when "I need a hug" lights up. Pick **GOODBYE** twice and it is spoken.
> 5. Open **Pain map** at the top and build "My chest hurts, 7 out of 10, sharp" in a few holds.

## Two hundred thousand blinks

In 1995, a stroke left Jean-Dominique Bauby, the editor of French Elle, able to move only his left eyelid. He was fully awake inside a body that no longer answered him. A speech therapist read him the alphabet, ordered by how often each letter appears in French, and he blinked when she reached the letter he wanted. Letter by letter, about two minutes for every word, he dictated a whole book: _The Diving Bell and the Butterfly_. It took about [200,000 blinks](https://en.wikipedia.org/wiki/The_Diving_Bell_and_the_Butterfly) and [about ten months](https://www.spokesman.com/stories/1997/mar/11/paralyzed-writer-found-way-to-soar/). He died two days after it was published.

Thirty years later, the method at many bedsides is almost the same. A partner points at a paper board or a screen steps through letters, the person waits for the right one, and everyone guesses the rest of the sentence to save time. The family learns to finish sentences. The person learns to accept the guess.

**We built Planchette for the person in that bed, and for the people who love them and are tired of guessing.**

## Inspiration

Bauby's story was our starting point. The research showed us he was not an exception.

- **Losing speech is common, not rare.** Between [80 and 95 percent of people with ALS](https://medrxiv.org/content/10.1101/2024.05.31.24308140v1.full) develop dysarthria, a loss of clear speech, as the disease progresses.
- **The fast option is expensive.** Dedicated eye-gaze communication devices are listed from about [$5,999 to $14,895](https://online.flippingbook.com/view/353809829/80/), before mounts, training and support.
- **Even the fast option is slow.** Eye-gaze typing runs at about [8 to 10 words a minute](https://research.google/blog/speakfaster-revolutionizing-communication-for-people-with-severe-motor-impairments/), against roughly 150 for spoken conversation.
- **The free option is slower still.** A classic row-column scanning board, the standard single-switch method, reached **1.50 words a minute** in our [benchmark](https://github.com/ahammadshawki8/planchette/blob/main/benchmark/results/results.md) on real everyday messages.
- **Language models can close the gap.** Google showed that large language models raised the text-entry rate of eye-gaze users with ALS by [29 to 60 percent](https://research.google/pubs/using-large-language-models-to-accelerate-communication-for-eye-gaze-typing-users-with-als/), but that work still assumes an eye tracker.

So we asked a different question: **what if the cheapest, simplest signal, one held blink from a laptop camera, could be made fast enough to hold a conversation?**

For Kiroween we wanted something spooky, and a spirit board was the perfect shape. A spirit board is already a single-pointer interface: the planchette glides, everyone waits, and a letter is chosen. Spirit boards were for hearing the dead. With Kiro, we built one for the living.

![Poster: 95 percent of people with ALS can lose clear speech, eye-gaze devices up to 15 thousand dollars, 1.5 words a minute on a scanning board, 200 thousand blinks for one book](https://ahammadshawki8.github.io/panaroma/files/909e57e9-f7ce-4626-947e-519fcd50d58f.png)

_The problem in four numbers. Every number is linked above._

## What it does

Planchette has two apps on one skeleton. **Seance** is the communication board, live on the web. **Possession** is a Kiro Crew app that lets a person who can only blink drive the Kiro agent.

### Wisp shows the family how it works

The first visit starts with Wisp, a small ghost in a violet witch hat. Wisp gives a game-style tour: a spotlight moves from part to part of the board while Wisp explains it, with a practice step on the live board. Caregivers do not need a manual or a training session. When the tour ends, Wisp settles in a corner and offers one tip at a time.

![GIF: Wisp the ghost guides a first-time visitor around the board with a spotlight](https://ahammadshawki8.github.io/panaroma/files/7e90e904-8382-48ee-8df4-b9f59100a1e4.gif)

_Wisp, the guide, on the live app._

### One signal, any body

Setup asks one question: what can you move? Every answer becomes the same single switch.

- **A key or a USB switch.** Space by default, changeable in Settings. Any accessibility switch that sends a key press works.
- **A blink.** Google MediaPipe Face Landmarker tracks the face and both eyes in the browser. A short calibration learns the person's own blink, and a deliberate held blink is told apart from a natural one. The video never leaves the laptop.
- **An Arduino switch.** Through Web Serial, with no driver and nothing to install, an Arduino becomes a switch: a button, a foot pedal, a touchless IR sensor, or any analog sensor such as a muscle sensor, sip-and-puff or a flex sensor.

![GIF: a person blinks at a laptop camera and the board picks letters and phrases, with the live camera preview showing the eye tracking](https://ahammadshawki8.github.io/panaroma/files/63a3dceb-6bdc-4085-9c6b-61d33b5ccf3c.gif)

_A real blink session: MediaPipe reads the blinks from a plain laptop camera._

![Side by side: a real Arduino Uno on a breadboard with an IR sensor and an LED, and the Planchette board showing the switch signal trace](https://ahammadshawki8.github.io/panaroma/files/b5a7b9aa-2d37-4868-b460-918fe44f73d6.jpg)

_Our real Arduino switch with an IR sensor (left) and the board reading its signal live (right)._

![GIF: a hand moves near the IR sensor and the board selects on the laptop screen](https://ahammadshawki8.github.io/panaroma/files/61c22e80-e137-42bb-b084-0350329f59d2.gif)

_Touchless: a hand near the IR sensor is a press._

### A conversation, not a spelling test

The board lights up one group of choices at a time. The person holds their signal for about half a second when their choice is lit, and the group narrows until one item is picked. A long hold is UNDO, at any moment. Nothing is spoken until GOODBYE is chosen twice.

What makes it fast is that the groups are not alphabetical. The engine ranks letters, word completions and whole sentences by how likely they are, so the likely answer is lit first. Three kinds of candidates share one board:

- **Letters** from a character model,
- **Words** from a word model,
- **Whole sentences** from a language model through our Cloudflare Worker.

Press **Listen**, and the partner's question is transcribed by Whisper on Groq. The next sentence suggestions answer that question. Ask "What do you need right now?", and "I need a hug" is a single pick away. The reply is spoken in a natural voice: Kokoro-82M runs on the device in a background worker, so it works even offline and in privacy mode.

![Poster: the partner asks, the board guesses, one hold picks, it speaks](https://ahammadshawki8.github.io/panaroma/files/342cd1d8-9c19-4ca8-8d08-e3390079409c.png)

_One signal, one hold, a whole sentence._

![GIF: the partner asks a question, the board offers answers, I need a hug is picked and spoken](https://ahammadshawki8.github.io/panaroma/files/d20fa1c2-049b-49df-995e-38d83b48ffc7.gif)

_A real conversation on the live app._

Every spoken line updates a personal cache, so the person's own phrases rise over time, and saved phrases such as "I want water" or "Please call the nurse" are always one pick away. The dwell time adapts between 0.8 and 2.4 seconds as the person uses it.

### The Pain map

Pain is hard to put into words, letter by letter. The Pain map is a second board: a body map, a 0 to 10 scale and pain types. Three picks compose "My chest hurts, 7 out of 10, sharp", and it is spoken. Our custom Kiro agent, board-smith, built this board from a one-page description.

![GIF: on the Pain map the person picks chest, then 7, then sharp, and the sentence is built](https://ahammadshawki8.github.io/panaroma/files/3f094625-8e1d-4cdc-966b-e0858b9a2379.gif)

_The Pain map, built by the board-smith Kiro agent._

### Possession: code with a blink

Bauby wrote a book with his blinks. We asked what else a blink should be able to make. What if someone with ALS wants to write code and build their own ideas?

Possession is Planchette's Kiro Crew app. It runs next to Kiro and speaks the Agent Client Protocol to `kiro-cli acp`. The single-switch board lists the open tasks from the project's Kiro specs. A blink picks a task, and a real Kiro agent session starts on it. The agent's steps stream into an activity feed. Whenever the agent asks for permission to write a file or run a tool, the board shows large YES and NO choices. **Nothing runs without a deliberate yes.** A spell mode lets the developer type a free-text answer with the same board.

Inside Kiro Crew, Possession ships with **Familiar**, its own agent with a skill and two crons: at 3 AM it rebuilds the person's phrase priors from the history imported from Seance, and at 8 AM it writes a short, kind morning summary for the caregiver.

![GIF: in Possession, a task is chosen from Kiro specs, Kiro works, asks permission, and finishes the turn](https://ahammadshawki8.github.io/panaroma/files/07718439-f0ff-4f18-8a6d-54513b5d2255.gif)

_Possession driving a real Kiro agent session with one switch._

## A real run: a feature built with only blinks

We tested Possession on a small notes app for caregivers, `care-notes`, with its own Kiro spec.

1. **Choose a project.** The board lit `care-notes`, and one hold opened it.
2. **Choose a task.** The board listed the open spec tasks. One hold picked `REM-T-1: Add a function that formats a gentle medication reminder`.
3. **Kiro works.** A real Kiro agent session started through ACP. Its steps, such as reading and writing files, streamed into the feed on the right.
4. **Kiro asks.** The agent asked for permission to write a file. The board showed YES and NO, and a deliberate hold on YES let it continue.
5. **Kiro finishes.** The turn ended with "Kiro finished this turn", with the code written, and without a single key press.

The same loop that built Planchette, a Kiro spec turned into working code, is now in the hands of someone who can only blink.

## How we built it

![Poster: three inputs feed planchette-core with signal, chooser and predictor modules, which feeds Seance, the Cloudflare Worker and Possession](https://ahammadshawki8.github.io/panaroma/files/3f9c561d-4965-46b7-9c38-7fe08124e6f2.png)

_One skeleton, two apps, any single signal._

### The skeleton: planchette-core

`packages/planchette-core` is a TypeScript library that both apps and the benchmark use. It never imports from them.

- **signal** turns raw input from any adapter (keyboard, MediaPipe blink, Arduino) into two intents, SELECT and UNDO, with hold, long-hold and refractory timing, plus blink calibration.
- **chooser** is a pure state machine for probability-ordered group scanning: `partition()` builds balanced groups by probability, `transition()` steps through them, and a timer driver runs the dwell.
- **predictor** blends a Kneser-Ney character model, a word trie, a decaying personal cache and phrase providers into one ranked list.

Because the core is pure and small, a new board or a new input is a few files, not a fork. That is what let us build a second app, Possession, on the same foundation.

### Seance and the Worker

Seance is React 19 and Vite, hosted on Cloudflare Workers with static assets on the free plan. Three Worker routes talk to Groq, and the key is a Worker secret that never reaches the browser:

- `/api/phrases`: `openai/gpt-oss-20b` suggests whole sentences, with the partner's question as context.
- `/api/transcribe`: `whisper-large-v3-turbo` hears the partner.
- `/api/speak`: `canopylabs/orpheus-v1-english` speaks, with Kokoro-82M on the device as the fallback, then the device's own voice.

Seance is also complete on the device itself: letter and word prediction, the Kokoro voice and every input method run in the browser, which is what powers privacy mode.

### How we used Kiro

Kiro is how Planchette was specified, built, steered and checked. Everything lives in `/.kiro` and `/powers` and opens in Kiro directly.

![Poster: 8 specs, 7 steering docs, 4 hooks, 1 custom agent, 1 Kiro power, 3 MCP servers, Kiro CLI over ACP, and a Kiro Crew app](https://ahammadshawki8.github.io/panaroma/files/90556455-c5ea-4578-886a-7e04dd4e15e6.png)

_Every Kiro surface, used for a purpose._

| Kiro feature                | How we used it                                                                                                                                                                                                                                                                                          | Why it mattered                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Spec-driven development** | Eight specs (core-signal, core-chooser, core-predictor, seance-app, partner-context, possession-crew-app, boards, benchmark) with EARS requirements, correctness properties and tasks: 224 requirements and 172 tasks. Requirement IDs such as `REQ-2.4` are cited in the code and tests they produced. | We built tier by tier, so the core was finished and tested before any app depended on it. Every line of code traces back to a requirement.         |
| **Kiro CLI (headless)**     | Our main build surface. Kiro CLI ran each spec's tasks headless, one spec tier at a time.                                                                                                                                                                                                               | Long task lists ran end to end without hand-holding, while the specs kept every run on track.                                                      |
| **ACP**                     | Possession's runtime. The app starts Kiro sessions, sends prompts, streams updates, answers permission requests and cancels turns over ACP's JSON-RPC.                                                                                                                                                  | Kiro is not only how we built Planchette, it is inside it: a person can steer a real coding agent with a single blink.                             |
| **Kiro Crew app**           | Possession ships as an installable Crew app: a UI page, a Node backend behind the Crew gateway with a verified HMAC signature, the Familiar agent, a skill and two crons.                                                                                                                               | Anyone with Kiro Crew can install it in one step, with the gateway guarding every request.                                                         |
| **Steering docs**           | Seven documents: `product.md`, `tech.md`, `structure.md`, `testing.md`, `accessibility-and-safety.md`, `design-language.md` (scoped to UI files) and `writing-style.md`.                                                                                                                                | Safety rules that must never bend, such as "nothing is approved automatically", live in one place every session reads.                             |
| **Agent hooks**             | Four hooks: core property tests on every core save, text rules on every text file, a new file in `boards/` registers the board and writes its tests, and a pre-commit review of the staged diff for secrets and rule breaks.                                                                            | The checks we would otherwise forget happen on their own, every time.                                                                              |
| **Custom agent**            | `board-smith` turns a one-page board description into a working board: definition, registration, tests, and a contrast and safety check. It can only write to the boards folder, its tests and the strings file.                                                                                        | New boards in minutes without touching the core. The Pain map was built this way.                                                                  |
| **Kiro power**              | The `planchette` power packages the skeleton: a `build-board` skill plus steering for single-switch boards.                                                                                                                                                                                             | Any builder can add a single-signal board to their own project with Kiro in one step.                                                              |
| **MCP servers**             | Context7 for current React 19, Vite 8, MediaPipe and fast-check 4 docs; Playwright to drive the real UI; the Cloudflare docs server for Worker, limit and Wrangler questions.                                                                                                                           | Answers came from current documentation, and the UI was checked in a real browser.                                                                 |
| **Property-based testing**  | A fast-check property for every invariant of the chooser, the signal processor and the predictor.                                                                                                                                                                                                       | P-CHO-5, "no group is ever empty", found the counterexample `scores=[5e-324, 0, 0]` in `partition()`, an edge case no hand-written test had tried. |

### Measured, not claimed

Our benchmark harness plays a single-switch user and types 100 real everyday messages from Keith Vertanen's [COMM2 AAC corpus](http://aactext.org/comm2/) with the real core chooser and Seance's settings. The AI answers are cached in the repository, so the run is reproducible.

![Poster: row-column scanning 1.50 words a minute, Planchette 4.10 (2.7x), Planchette with the partner question 6.16 (4.1x)](https://ahammadshawki8.github.io/panaroma/files/a8e548d7-354d-4ebd-9836-135e8f697193.png)

_Words per minute with one switch. Method and tables in benchmark/results/results.md._

- **4.10 words a minute** with letters and word cards: **2.7 times** classic row-column scanning on the same messages.
- **6.16 words a minute** when Planchette hears the partner's question: **4.1 times** row-column scanning.
- **Every message comes out exactly right**, even when 2 percent of presses are accidental or missed, because UNDO recovers each mistake.

### Safety and privacy by design

- **Privacy mode:** nothing the person writes leaves the device. Local prediction and the on-device voice keep working.
- **Camera frames** are processed on the device and never uploaded.
- **Personal data** lives in the browser and can be exported, imported or deleted from Settings.
- **Nothing is spoken** without GOODBYE chosen twice, and UNDO is always one long hold away.
- **No agent action** in Possession happens without a deliberate YES.
- **No flashing** anywhere. Calm mode and reduced motion turn all motion off.

## Challenges we ran into

**Telling a choice from a natural blink.** People blink every few seconds without meaning anything by it. We built a short calibration that learns each person's own eye openness, a hold of about half a second for a deliberate blink, and a refractory window after every selection. The result is a blink switch that ignores ordinary blinking and answers a held one, from a plain laptop camera.

**Making the AI help without taking over.** A language model that speaks for the person would be the wrong product. We made AI one kind of candidate among letters and words, ranked by the same chooser, so the person always decides and can always spell exactly what they mean. Letters and words alone reach 4.10 words a minute, and AI answers to the partner's question lift it to 6.16.

**A hardware switch a caregiver can trust.** Cheap IR modules differ in sensitivity from one to the next. We tuned the sensor and wiring, gave analog sensors separate on and off levels in the firmware so they never flicker, and added a live signal trace to the board, so a caregiver sees every press before relying on it.

**Driving a coding agent with one switch.** An agent produces long, fast streams of text and asks for permission at any moment. Possession settles finished steps, wraps long tool titles, and waits for a slow, deliberate yes on every permission, however long the person needs.

## Accomplishments that we're proud of

- **A live product, not a mock-up.** Seance is deployed and free to use in any browser.
- **Real hardware.** A real Arduino Uno with an IR sensor drives the live board, and the same firmware accepts a button, a foot pedal or a muscle sensor.
- **Measured speed.** 2.7 times faster than standard scanning on a public AAC corpus, and 4.1 times faster when it hears the question.
- **Coding by blink.** A real Kiro agent session, picked, approved and finished with one switch.
- **Tested deeply.** 510 unit and property tests, 56 of them fast-check property checks, plus 7 browser tests with an axe accessibility check.
- **Every Kiro surface used for a purpose:** 8 specs, 224 requirements, 7 steering documents, 4 hooks, a custom agent, a Kiro power, 3 MCP servers, Kiro CLI over ACP, and a Kiro Crew app.

## What we learned

- **Speed in AAC comes from order, not from more buttons.** Putting the likely choice first did more than any layout change.
- **The partner's question is the most valuable context.** Hearing it lifted speed from 5.13 to 6.16 words a minute on the same answers.
- **Specs make two people feel like a team of ten.** Writing requirements first let us build the core, two apps and a benchmark in parallel without losing track of what each part promised.
- **Accessibility rules belong in steering.** Once "no auto-approve" and "no flashing" were in steering, every session followed them.

## What's next for Planchette

- **More languages,** starting with Bangla. The character and word models train from plain text, so a new language is a new corpus.
- **Partnerships** with ALS associations and stroke rehabilitation teams, to bring Planchette to more bedsides.
- **More boards** through the board-smith agent and the Kiro power: medical needs, daily routines, and boards made by families.
- **Bedside kits:** a ready-to-use Arduino switch and stand that any family can set up in minutes.
- **More of Possession:** reviewing diffs and running tests by blink, so a developer who loses motor function keeps building.

## Why Planchette deserves to win

### 1st place overall

Planchette is strong on all five judging criteria at once.

- **Potential Impact:** it gives a voice back to people with ALS, locked-in syndrome, a high spinal injury or a ventilator, for free, in any browser, with a laptop camera or one switch. Up to 95 percent of people with ALS lose clear speech, and Planchette reaches them with hardware they already own.
- **Technological Implementation:** every Kiro surface is used for a purpose: 8 specs and 224 requirements, 7 steering documents, 4 hooks, a custom agent, a Kiro power, 3 MCP servers, Kiro CLI over ACP and a Kiro Crew app, with property tests that caught real edge cases.
- **Design:** a complete, calm product, not a proof of concept: a guided tour by Wisp, a calm mode, no flashing, UNDO everywhere, a natural voice and a Pain map for the moments that matter most.
- **Innovation:** a spirit board turned into probability-ordered scanning, combined with partner listening, on-device blink detection, an Arduino switch for any sensor, and coding by blink.
- **Presentation:** a live demo anyone can try in 60 seconds, real hardware on camera, a reproducible benchmark, and a film that follows one blink from Bauby's book to a conversation today.

### Best Skeleton Crew

The category asks for a skeleton lean enough to be clear and flexible enough for distinct applications. `planchette-core` is three small, property-tested modules (signal, chooser, predictor) with a one-way dependency rule. On it we built two applications as different as they can be: Seance, a communication board for patients and families, and Possession, a developer tool that drives a coding agent. The same skeleton also runs the benchmark, a second board (the Pain map) and any input from a key to a muscle sensor. With the `planchette` Kiro power, anyone can grow a new single-signal board from it in their own project.

### Best Kiro Crew App

Possession is judged on value and technical innovation, and it brings both. Its value: a developer who can only blink can pick a Kiro spec task, follow the agent's work and approve every action, so losing motor function no longer means losing the ability to build. Its innovation: a Node backend that speaks the Agent Client Protocol to `kiro-cli acp`, behind the Crew gateway with a verified HMAC signature, plus the Familiar agent, a caregiver-summary skill and two crons that connect it back to Seance. We proved it with a real run: a feature for a notes app, built by Kiro with only blinks.

### Best Student Project

Planchette was built by two students, Nourin Zaman of BRAC University and Ahammad Shawki of Bangladesh University of Engineering and Technology. In one hackathon, a two-person student team shipped a live web app, a Kiro Crew app, real Arduino hardware, a benchmark on a public research corpus and more than 500 tests, all spec-first with Kiro. It shows what students can build when the tools let a small team work like a large one.

### Best Demo

Our film tells one story in under three minutes: Bauby's 200,000 blinks, the problem today in three sourced numbers, then the product working end to end. Wisp's tour, a real conversation answered with one pick, a real blink on a laptop camera, a real Arduino with an IR sensor, the Pain map, and Possession driving Kiro, closing on the speed results and the team. Every shot of the product is a real recording of the live app, and judges can repeat the whole demo themselves in 60 seconds.

![Poster: a typical AI entry is one model call behind a text box, Planchette is probability-ordered scanning controlled by one signal](https://ahammadshawki8.github.io/panaroma/files/ff1781a5-7635-4c1f-aca1-ef7e182e6432.png)

_What makes Planchette different._

## What makes Planchette different

- **The AI moves the board, the person decides.** Most AI entries are one model call behind a text box. In Planchette the model only reorders choices, so the person always says exactly what they mean.
- **It needs no hands and no special hardware.** A blink on a laptop camera, one key, or any sensor on a cheap Arduino.
- **It is measured.** Every speed claim comes from a reproducible benchmark on a public corpus.
- **It is a skeleton, not a one-off.** One core, two very different apps, and a Kiro power so others can build their own single-signal boards.
- **It reaches beyond talking.** With Possession, a blink can also write code.

## Research and sources

- Jean-Dominique Bauby, _The Diving Bell and the Butterfly_ (1997): [Wikipedia](https://en.wikipedia.org/wiki/The_Diving_Bell_and_the_Butterfly), [The Spokesman-Review, 1997](https://www.spokesman.com/stories/1997/mar/11/paralyzed-writer-found-way-to-soar/)
- Speech loss in ALS: [medRxiv preprint, 2024](https://medrxiv.org/content/10.1101/2024.05.31.24308140v1.full)
- Eye-gaze device prices: [Closing The Gap resource directory](https://online.flippingbook.com/view/353809829/80/)
- Eye-gaze typing speed: [Google Research, SpeakFaster](https://research.google/blog/speakfaster-revolutionizing-communication-for-people-with-severe-motor-impairments/)
- Language models for eye-gaze users with ALS: [Google Research, Nature Communications 2024](https://research.google/pubs/using-large-language-models-to-accelerate-communication-for-eye-gaze-typing-users-with-als/)
- Benchmark data: Keith Vertanen, "A Collection of Conversational AAC-like Communications" (COMM2), ASSETS 2013, [aactext.org](http://aactext.org/comm2/)
- Our benchmark method and results: [benchmark/results/results.md](https://github.com/ahammadshawki8/planchette/blob/main/benchmark/results/results.md)
- Open-source foundations: Google MediaPipe Face Landmarker, Kokoro-82M (Apache 2.0), React, Vite, fast-check, Vitest, Playwright, and the Groq-hosted models gpt-oss-20b, Whisper large v3 turbo and Orpheus.

## Built with

kiro, kiro-cli, kiro-crew, agent-client-protocol, typescript, react, vite, node.js, cloudflare-workers, groq, whisper, gpt-oss, orpheus, kokoro, mediapipe, web-serial, arduino, webassembly, fast-check, vitest, playwright, mcp, context7

## Team

- **Nourin Zaman**, student at BRAC University.
- **Ahammad Shawki**, student at Bangladesh University of Engineering and Technology.

Planchette. Where every blink becomes a conversation.
