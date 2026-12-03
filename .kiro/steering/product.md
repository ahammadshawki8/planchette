---
inclusion: always
---

# Product: Planchette

Planchette is an open-source skeleton for interfaces controlled by a single signal: a blink, a
keypress, or one physical switch. A prediction engine moves the planchette toward what the user
most likely means so that one blink can choose a letter, a word, or a whole sentence.

## The two applications

**Seance** (`apps/seance`) is a web communication board for people with ALS/MND, locked-in
syndrome, or anyone temporarily voiceless (for example intubated ICU patients). It listens to the
question a family member asks, pre-ranks likely answers, and speaks the result aloud in a natural
voice. It ships in English (the i18n layer is ready for more languages). It is hosted on Cloudflare
(free plan, no credit card). Input: a keyboard or USB switch, a webcam blink, or an Arduino switch
(button or touchless IR sensor) over Web Serial.

**Possession** (`apps/possession`) is a Kiro Crew app that lets a developer drive the Kiro agent
by blinking. The user picks a spec task, answers the agent's questions, and approves or rejects its
actions - all from a single-switch board. The ACP bridge in the backend spawns `kiro-cli acp` and
speaks JSON-RPC over stdio. Familiar, the nightly cron agent inside Possession, learns personal
phrases from imported Seance logs (3 AM) and writes a kind morning summary for a caregiver (8 AM).

## Users

- People with ALS/MND, locked-in syndrome, high spinal injury, or temporary voicelessness.
- Developers who have lost motor function and need to continue working with Kiro.
- Caregivers who set up the device and monitor the morning summaries.

## The single-signal principle

Every feature must be operable with exactly one input event (a blink, one key, one switch
activation). Multi-step flows are allowed; simultaneous inputs are not required.

## Safety rules (non-negotiable)

- Nothing is spoken, sent, or executed without explicit user confirmation.
- Letter-by-letter spelling is always reachable from any board state.
- An undo is always available after every selection.
- In Possession, an ACP permission request is never auto-approved. Every approval is a deliberate
  board selection.
- Privacy mode: when enabled, no data leaves the device. Char and word models only; no server calls.

## Out of scope

- Eye-tracking hardware (we use a webcam blink signal, a keyboard or USB switch, or a one-button
  Arduino switch).
- Voice cloning.
- Medical diagnosis or clinical AAC assessment. Planchette is a communication aid, not a medical
  device.
- Any paid tier of any API or hosting service. Free tiers only.
- AWS (no credit card on file anywhere; Cloudflare is the host).
