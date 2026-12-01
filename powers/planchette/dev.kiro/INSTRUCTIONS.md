# Planchette Power

The **planchette** power lets you build single-switch scanning boards: interfaces controlled by one blink, one keypress, or one physical switch.

## What it does

Instead of making the user step through every option, a prediction engine moves the planchette toward what they most likely mean. One signal can choose a letter, a word, or a whole sentence.

## What you get

- A TypeScript skeleton (`@planchette/core`) with signal processing, chooser, and predictor
- Two example apps:
  - **Seance**: a web communication board for people with ALS/MND or locked-in syndrome
  - **Possession**: a Kiro Crew app that lets a developer drive the Kiro agent by blinking
- A custom agent (`board-smith`) that generates new scanning boards from one-page specs
- Design tokens, accessibility rules, and safety patterns for single-switch interfaces

## How to use it

1. **Install the dependencies:**

   ```
   npm install
   ```

2. **Build the core library:**

   ```
   npm run build --workspace @planchette/core
   ```

3. **Run Seance (the communication board):**

   ```
   npm run dev --workspace @planchette/seance
   ```

   Open `http://localhost:5173` and try the keyboard switch (Space bar) or webcam blink mode.

4. **Generate a custom board:**

   ```
   kiro-cli chat --agent board-smith
   ```

   Then give it a spec path like `.kiro/boards/voodoo.md`.

5. **Read the docs:**
   - `.kiro/boards/README.md`: how to write a board spec
   - `.kiro/steering/design-language.md`: color tokens, fonts, motion
   - `.kiro/steering/accessibility-and-safety.md`: single-switch rules, contrast, undo

## Skills included

See `skills/build-board/SKILL.md` for step-by-step instructions on building a single-switch scanning board with the planchette skeleton.

## Rules and constraints

- **One signal only:** every feature must be operable with exactly one input event (no simultaneous keys, no gestures)
- **Undo is mandatory:** after every selection, an undo is available for at least one full dwell cycle
- **Confirm before action:** nothing is spoken, sent, or executed without explicit user confirmation
- **Calm mode:** high contrast, no motion, no ornament (always available)
- **Privacy mode:** no data leaves the device when enabled
- **Free tier only:** the hosted app uses Cloudflare free plan and Groq free tier (no credit card)

## Who this is for

- People with ALS/MND, locked-in syndrome, or high spinal injury who need to communicate
- Developers who have lost motor function and need to continue working
- Anyone building assistive technology for single-switch users

## Repository structure

```
/packages/planchette-core   shared TypeScript library
/apps/seance                web communication board (React, Cloudflare)
/apps/possession            Kiro Crew app (UI + Node backend + agents)
/.kiro/boards               one-page board specs
/.kiro/agents               board-smith agent + prompt
/powers/planchette          this power
```

## License

MIT - see LICENSE in the repository root.

## Links

- Repository: https://github.com/ahammadshawki8/planchette
- Issues: https://github.com/ahammadshawki8/planchette/issues
- Seance demo: (hosted URL will be added when deployed)
