# Planchette: demo video script

Target length: 2:59 (strictly under 3:00).

## Voices

The two voices are the same Kokoro voices the app itself uses.

- **HEART** (`af_heart`, female): the narrator.
- **MICHAEL** (`am_michael`, male): _his_ voice, every line the person says through Planchette. Set
  Seance to the Michael voice (Settings, Voice) before recording, so the app speaks in the same voice
  as the video.

## Story thread

The video opens with a real man who wrote a book with 200,000 blinks, follows one person through a
conversation today, and ends back on that number.

---

## 1. Cold open: the 200,000 blinks (0:00 to 0:20)

**Visual:** Black screen, a single clock tick. Then an extreme close-up of an eye (stock). The
alphabet appears letter by letter, in the frequency order his therapist used:
**E S A R I N T U L O M D P C F B V H G J Q Z Y X K W**. The eye blinks and one letter lights up.
Repeat this three times, faster each time.

**HEART:** "In 1995, a stroke left Jean-Dominique Bauby able to move one eyelid. Someone read him the
alphabet, letter by letter, and he blinked at the right one. His book took two hundred thousand
blinks. About two minutes for every word."

**On screen:** `200,000 blinks | 10 months | 1 book`

## 2. The problem today (0:20 to 0:40)

**Visual:** Stock footage: a hospital bed, a ventilator, a caregiver holding a hand, a family member
pointing at a paper letter board. Three stat cards slide in, one by one.

**HEART:** "Thirty years later, many people still talk this way. Up to ninety-five percent of people
with ALS lose clear speech. Eye-gaze devices cost thousands of dollars. A classic scanning board
manages about one and a half words a minute."

**Cards:**

- `80 to 95% of people with ALS develop speech loss (dysarthria)`
- `Eye-gaze AAC devices: $6,000 to $15,000`
- `Row-column scanning: 1.5 words/min (our benchmark)`

## 3. The turn (0:40 to 0:48)

**Visual:** Cut to black. The music drops out. The planchette glides across the spirit board in the
app, with Wisp's hum. Then the logo and title card.

**HEART:** "Spirit boards were for hearing the dead. We built one for the living."

**Title:** `PLANCHETTE: Where Every Blink Becomes a Conversation`

## 4. Wisp welcomes you (0:48 to 1:02)

**Visual:** Screen recording of the live site on first visit. Wisp floats in and the spotlight tour
moves across the board. Let Wisp's hum and its typed lines play for 2 to 3 seconds without
narration.

**HEART:** "Meet our cute spookey avatar Wisp. It welcomes every new visitor and walks a family through the board. Planchette
needs only one signal: a key, a switch, or a blink."

**Lower third:** `Live on Cloudflare Workers | free, no install`

## 5. The conversation, by blink (1:02 to 1:38): the hero scene

**Visual:** Split screen. On the left, you on camera, still, with only your eyes moving. On the
right, the app with the camera preview and the blink meter visible. A partner stands beside you,
off camera or in frame.

**HEART:** "His partner asks a question."

**PARTNER (real voice, recorded live):** "What do you need right now?"

**Visual:** The **Listen** button glows, and whole-sentence answers fill the Suggestions column. You
blink: the group narrows, then you blink on the sentence. Choose GOODBYE twice.

**HEART:** "Planchette hears it and offers whole answers. Instead of stepping through every letter,
it moves toward what he most likely means, so one blink picks a letter, a word or a sentence."

**MICHAEL (the app speaking):** "I need a hug."

**Visual:** A quick cut to the Pain map board (`/?board=voodoo`). Blink on the chest, then 7, then
sharp.

**HEART:** "Blinks are read by the camera, on the device. When pain is hard to put into words, the
Pain map board does it, made by board-smith, our custom Kiro agent, from a one-page spec."

**MICHAEL (the app):** "My chest hurts, 7 out of 10, sharp."

**Lower thirds, timed to each mention:**

- `MediaPipe blink detection | on device`
- `Partner speech: Whisper via Groq | Cloudflare Worker`
- `Voice: Kokoro-82M, running in the browser`
- `Kiro custom agent: board-smith built the Pain map`

## 6. Hardware (1:38 to 1:52)

**Visual:** Real footage: the Arduino Uno on the breadboard, a finger pressing the button, the LED
lighting up, and the board on screen moving in sync. Then a hand slowly approaching the IR sensor,
and the board selects. End on the "Connected | 12 presses" status light.

**HEART:** "Not everyone can blink reliably, so any Arduino becomes a switch: a button, a foot pedal,
or a touchless sensor. Plug it in, press connect. No drivers."

**Lower third:** `Arduino Uno | Web Serial | about 60 lines of firmware`

## 7. Possession (1:52 to 2:18)

**Visual:** Turn to a laptop running Kiro Crew. Open Possession in the Crew dashboard. The task list
comes from `.kiro/specs`. A blink selects a task, and the Kiro agent's activity streams in. A
permission card appears with big YES and NO, and a blink chooses YES. Cut to `app.json`, with the
Familiar agent and its two crons highlighted.

**HEART:** "Then we asked: what if the person who lost their voice writes code? Possession is a Kiro
Crew app. It lists the tasks in a project's Kiro specs, and a blink hands one to the Kiro agent over
the Agent Client Protocol. Nothing runs without a deliberate yes. Overnight, Familiar, its Crew
agent, learns his phrases, and every morning writes a gentle note for his caregiver."

**Lower thirds:**

- `Kiro Crew app`
- `kiro-cli acp | Agent Client Protocol`
- `Familiar: Crew agent | crons 3 AM and 8 AM`

## 8. How we built it (2:18 to 2:45)

**Visual:** A fast, rhythmic montage, cut on the beat:

- the `.kiro/specs` tree, with a counter rolling to **224 requirements**;
- a terminal running a Kiro CLI tier headless;
- the steering files;
- the hooks panel;
- `powers/planchette`;
- the test output reading **504 passed**;
- the benchmark bar chart animating up, from 1.50 to 4.10 to 6.16 words per minute.

**HEART:** "Planchette was designed spec-first in Kiro: eight specs, two hundred twenty-four
requirements, built tier by tier with Kiro CLI. Steering holds the safety rules, hooks rerun the
property tests on every save, and a Kiro power lets anyone build their own board. Underneath, an
on-device language model and probability-ordered scanning. On a hundred real AAC messages, it is
nearly three times faster than row-column scanning, and four times faster when it hears the
question."

**Lower thirds:**

- `Kiro: specs | steering | hooks | custom agent | power | MCP | Kiro CLI`
- `Kneser-Ney n-gram + word model + personal cache`
- `56 property-based checks (fast-check)`

## 9. Close (2:45 to 2:59)

**Visual:** Return to the eye close-up from the opening, then a match cut to _your_ eye blinking. The
app speaks the final line. Then the logo, the URL, and "Built with Kiro".

**HEART:** "Two hundred thousand blinks for one book. We want every blink to become a conversation."

**End card:**

- `planchette.planchette-seance.workers.dev`
- `github.com/ahammadshawki8/planchette`
- `Built with Kiro | Kiroween 2026`

---

## Timing

The narration is about 385 words. Spoken at a normal pace, that is about 2:35, which leaves roughly
24 seconds for the partner's live question, Wisp's hum, the pauses after each app line, and the
music hit at 0:40.

## What to record

1. **The blink conversation (scene 5):** about 5 takes. The AI suggestions differ each time, so keep
   the best one. Use the live site, with the Michael voice and the camera preview visible.
2. **The Pain map:** a short take.
3. **The Arduino:** button and LED, the IR sensor, and the status light, filmed close-up with steady
   light.
4. **Possession in Kiro Crew:** pick a task, see the agent stream, approve a permission.
5. **Wisp's first visit:** use an incognito window so the tour starts fresh.
6. **Screen captures for the montage:** the specs tree, a Kiro CLI run, the tests passing, the
   benchmark chart.

## Production notes

- **Stock footage:** royalty-free sources only (Pexels, Pixabay); search "eye close up", "hospital
  bed", "holding hands patient". Do not use news reports or clips from the Bauby film: they are
  copyrighted, and Devpost can disqualify a video with unlicensed material. The animated alphabet
  tells his story better anyway.
- **Music:** record the app's own ambient score (it is generated live and is ours) as the background
  track, so there is no licensing risk and it sounds like the app.
- **Captions:** burn in captions for every spoken line. Many judges watch muted, and an
  accessibility project needs captions anyway.
- **Upload:** export 1080p and upload to YouTube as **Public**. Check that the final length is
  under 3:00.

## Facts behind the script

- Bauby: about 200,000 blinks, about two minutes per word, ten months.
  [Wikipedia](https://en.wikipedia.org/wiki/The_Diving_Bell_and_the_Butterfly),
  [Spokesman-Review, 1997](https://www.spokesman.com/stories/1997/mar/11/paralyzed-writer-found-way-to-soar/)
- Speech loss in ALS: 80 to 95% develop dysarthria, hence "up to 95% lose clear speech", not "lose
  all speech". [medRxiv](https://medrxiv.org/content/10.1101/2024.05.31.24308140v1.full)
- Eye-gaze device cost: Tobii I-110 about $5,999; some systems reach $14,895.
  [Closing The Gap directory](https://online.flippingbook.com/view/353809829/80/)
- Speed numbers come from our own benchmark (`benchmark/results/results.md`): 2.7x is 4.10 vs 1.50
  words per minute; 4x is 6.16 vs 1.50.

## Final narration, as rendered

The film uses exactly these lines (times are from the start of the video).

- 0:00.60 **HEART:** In nineteen ninety-five, a stroke left Jean-Dominique Bauby able to move one eyelid.
- 0:06.75 **HEART:** Someone read him the alphabet, letter by letter, and he blinked at the right one.
- 0:11.88 **HEART:** That is how he wrote The Diving Bell and the Butterfly. Two hundred thousand blinks.
- 0:18.20 **HEART:** Up to ninety-five percent of people with A.L.S. lose clear speech.
- 0:23.02 **HEART:** Eye-gaze devices cost thousands of dollars.
- 0:26.62 **HEART:** A classic scanning board manages about one and a half words a minute.
- 0:31.43 **HEART:** And the people who love them learn to guess.
- 0:35.30 **HEART:** For Kiroween, we wanted something spooky: a spirit board.
- 0:39.67 **HEART:** Spirit boards were for hearing the dead.
- 0:42.58 **HEART:** With Kiro, we built one for the living.
- 0:45.77 **HEART:** Introducing Planchette. Where every blink becomes a conversation.
- 0:50.75 **HEART:** Let's see it in action.
- 0:53.27 **HEART:** Wisp, a friendly little ghost, is Planchette's guide. It shows every new family how the board works.
- 1:00.12 **HEART:** Planchette needs only one signal. A key, a switch, or a blink.
- 1:07.67 **BELLA (partner):** What do you need right now?
- 1:10.08 **HEART:** Whisper on Groq hears the question. Planchette offers whole answers.
- 1:14.78 **HEART:** It guesses what he means, so one blink can pick a whole sentence.
- 1:19.22 **FENRIR (the app):** I need a hug.
- 1:22.70 **HEART:** Google's MediaPipe reads his blinks from a laptop camera, right on the device.
- 1:31.30 **HEART:** Not everyone can blink reliably, so Planchette works with an Arduino too.
- 1:36.45 **HEART:** Here it's an IR sensor, but any sensor works: a button, a pedal, even a muscle sensor.
- 1:44.78 **HEART:** For pain, there's a Pain map, built by board-smith, our custom Kiro agent.
- 1:49.92 **FENRIR (the app):** My chest hurts. Seven out of ten. Sharp.
- 1:54.10 **HEART:** What if someone with A.L.S. wants to write code, and build their own ideas?
- 1:58.95 **HEART:** Planchette has a Kiro Crew app for that, called Possession.
- 2:02.88 **HEART:** A blink picks a task. Kiro builds it, only after a deliberate yes.
- 2:07.92 **HEART:** We tested it: with only blinks, Kiro built features for a small notes app.
- 2:13.93 **HEART:** We built it spec-first with Kiro: eight specs, two hundred twenty-four requirements.
- 2:19.55 **HEART:** Kiro steering, hooks, and a Kiro power kept it safe and tested.
- 2:24.25 **HEART:** With a language model on the device, Planchette is nearly three times faster than standard scanning. Four times, when it hears the question.
- 2:33.47 **HEART:** Why Planchette? It's free, it runs in any browser, and it gives a voice back with one signal.
- 2:39.95 **HEART:** Planchette was built by two students, Nourin Zaman and Ahammad Shawki.
- 2:44.93 **HEART:** A Skeleton Crew spirit board, a Kiro Crew app, and a live demo you can try today.
- 2:51.85 **HEART:** We want every blink to become a conversation.
- 2:55.40 **HEART:** Planchette.

Total: 178.8 s.
