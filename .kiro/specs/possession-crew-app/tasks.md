# Possession Crew App: Tasks

## Backend Tasks

- [x] **TASK-PO-1: ACP protocol types**
      Define TypeScript interfaces for JSON-RPC 2.0 messages, ACP methods (initialize, session/new, session/prompt, session/cancel), notifications (session/update variants), and agent-to-client requests (session/request_permission). Match verified protocol facts from context.

- [x] **TASK-PO-2: AcpClient implementation**
      Implement AcpClient class: spawn kiro-cli acp, line framing (split on \n), request id management, pending promises map with 30s timeout, notification handlers, agent request handlers, auto-reply -32601 for unknown methods, restart on crash, clean shutdown. Full unit tests with fake child_process (no real kiro-cli).

- [x] **TASK-PO-3: SessionManager implementation**
      Implement SessionManager: one session per projectPath (map of path to sessionId), prompt queue, initialize/session/new on first use, forward prompts to AcpClient, cancel support, event emission for UI. Unit tests with fake AcpClient.

- [x] **TASK-PO-4: TaskParser implementation**
      Implement TaskParser.parse(markdown) to extract `- [ ] **TASK-ID: title**` from .kiro/specs/*/tasks.md. Return array of {specName, taskId, title}. Property test: parse(render(tasks)) round-trips. Property test: parse never throws on fc.string().

- [x] **TASK-PO-5: Path validation utility**
      Implement validateProjectPath(path, roots) using path.resolve and startsWith check. Throw on paths outside allow-list. Unit tests with various traversal attempts (../, symlinks conceptually).

- [x] **TASK-PO-6: HMAC verification middleware**
      Implement verifyHmacSignature(req, secret) parsing X-Crew-Proxy header, extracting timestamp and hmac, computing expected HMAC over `timestamp:METHOD:/api/path[?query]:sha256hex(body)`, accepting hex or base64, checking timestamp within 60s. Throw 401 on mismatch. Skip if POSSESSION_DEV=1. Unit tests with known signatures.

- [x] **TASK-PO-7: HTTP server and routes**
      Implement Node HTTP server (no framework or use fastify/express minimal): GET /health, GET /api/projects, POST /api/session, GET /api/tasks, POST /api/prompt, POST /api/permission, POST /api/cancel, GET /api/events (SSE with fallback to polling ?since=seq). Apply HMAC middleware to /api/* routes. Load port and secret from env/file per design. Unit tests with supertest or fetch.

- [ ] **TASK-PO-8: Event stream management**
      Implement SSE event stream with sequential event numbering. Store last N events for polling clients. Emit events: session_ready, agent_message (merged chunks), tool_call, permission_request, turn_complete, error. Unit tests for SSE format and polling fallback.

## UI Tasks

- [x] **TASK-PO-9: Design tokens and global styles**
      Create ui/src/tokens.css with color tokens from Seance index.css, typography (Outfit + Atkinson Hyperlegible), layout variables. Import in ui/src/index.tsx. Add @fontsource/outfit and @fontsource/atkinson-hyperlegible dependencies.

- [x] **TASK-PO-10: API client wrapper**
      Implement ui/src/api/client.ts with methods: getProjects(), createSession(path), getTasks(), sendPrompt(text or taskId), respondPermission(reqId, optId), cancel(), subscribeEvents(handler). Use ctx.fetch if ctx provided (Crew mode), else fetch to same origin (standalone). TypeScript strict.

- [x] **TASK-PO-11: Board state machine**
      Implement App.tsx state machine: NoSession -> SessionIdle -> AgentWorking -> (PermissionRequest | AgentQuestion) -> SessionIdle. Map states to candidate lists for chooser. Use @planchette/core KeyboardAdapter (Space key) and chooser with partition/TimerDriver.

- [x] **TASK-PO-12: Board component with chooser**
      Implement Board.tsx rendering candidate groups from chooser state, planchette position animation (CSS transform + ember glow), handle SELECT/UNDO from KeyboardAdapter signal processor, call appropriate API methods on selection. Use Lucide icons. ARIA live region for announcements.

- [x] **TASK-PO-13: Progress cards**
      Implement ProgressCard.tsx displaying agent text chunks (merged), tool call status, with ember accent. No auto-scroll during dwell. Calm mode support (no gradient, high contrast).

- [x] **TASK-PO-14: Library build and mount**
      Configure vite.config.ts for library mode: entry ui/src/index.tsx, output ui/dist/index.mjs, externals (react, react-dom, react/jsx-runtime, lucide-react, @kirocrew/app-sdk). Export mount(el, ctx) function. Standalone dev mode with ui/index.html and ui/src/dev.tsx. Build script compiles to dist/.

- [x] **TASK-PO-15: Accessibility pass**
      Add visible focus styles (:focus-visible with ember outline), live region for board state changes, reduced motion support (@media prefers-reduced-motion: reduce sets all durations to 0), ARIA labels on all buttons, keyboard Enter support. Test with keyboard only.

## Agent and Skill Tasks

- [x] **TASK-PO-16: Familiar agent manifest**
      Create agents/familiar.json with name, model: auto, description (learns personal phrases from Seance logs), prompt (analyze imported history, extract frequent phrases by time of day, output priors JSON), tools: [@kirocrew-core].

- [x] **TASK-PO-17: Caregiver summary skill**
      Create skills/caregiver-summary/SKILL.md defining inputs (Seance history JSON), outputs (priors JSON + summary text), and skill logic: nightly rebuild of phrase priors, morning summary generation (kind, short, no medical claims), send via Crew channel or write to app data dir.

## Integration Tasks

- [x] **TASK-PO-18: app.json manifest**
      Create app.json at apps/possession/ root with all fields per requirements: name possession, version 0.1.0, displayName "Possession", ui.entry, ui.pages with route /apps/possession and icon Ghost, backend config, agents, skills, crons (familiar-nightly at 0 3 * * *, familiar-morning at 0 8 * * *), permissions.

- [x] **TASK-PO-19: Package.json scripts and dependencies**
      Update apps/possession/package.json: add scripts (build: build backend + ui, dev: POSSESSION_DEV=1 node backend/dist/server.js, test: vitest run), dependencies (react, react-dom as devDependencies; @planchette/core workspace; lucide-react, @fontsource/outfit, @fontsource/atkinson-hyperlegible), build config pointing to backend/tsconfig.build.json and ui vite build.

- [ ] **TASK-PO-20: Integration tests**
      Add tests/Integration.test.ts: spawn backend in test mode, call API endpoints, verify responses. Mock ACP process. Test permission flow end-to-end. Use Vitest with node environment.

- [ ] **TASK-PO-21: Build verification**
      Run `npm run build --workspace @planchette/possession`, verify backend/dist/server.js and ui/dist/index.mjs exist, check file sizes reasonable (< 500KB each), run smoke test importing the mount function.

## Tier 3b Polish Tasks

- [x] **TASK-PO-22: Add LogoMark brand component to ui/src/brand/**
      Copy LogoMark.tsx from seance with the triangle + circle SVG and ember gradient. Same design as the Seance mark.

- [x] **TASK-PO-23: Create Header component with LogoMark, wordmark, tagline, status pill**
      Outfit 700 wordmark, mauve+ember gradient tagline "Where Every Blink Becomes a Conversation.", status pill (No project/Ready/Kiro is working/Waiting for you).

- [x] **TASK-PO-24: Style scan highlight with ember glow and dim non-focus options**
      data-focus=in gets --glow-ember + ember border, out gets 55% opacity, 220ms spring transition. Large 1.5rem+ type, generous spacing, 960px max width centered.

- [x] **TASK-PO-25: Enhance App.tsx phases with progress cards**
      AgentWorking shows scrolling progress cards (agent text merged per turn, tool calls as compact cards with status pending/in_progress/completed/failed), board shows Cancel turn + Keep watching. Tasks grouped by spec name headings.

- [x] **TASK-PO-26: Implement spell mode with letter board + quick replies**
      a-z, SPACE, BACK, SEND options + 4 quick replies (Yes, No, Continue, Stop). Typed text shows above board.

- [ ] **TASK-PO-27: Add input choice toggle (Keyboard/Camera blink)**
      Settings toggle, Camera uses BlinkAdapter through Board's createAdapter prop, fallback with notice on error.

- [x] **TASK-PO-28: Backend Familiar endpoints: POST /api/familiar/import, GET /api/familiar/summary**
      Import validates Seance JSON (max 1MB), saves to data dir; summary returns local computed summary with phrase counts from last 24 hours.

- [x] **TASK-PO-29: Familiar UI panel showing latest summary**
      Small panel in App.tsx displaying summary from GET /api/familiar/summary in a banner below the header with ghost background and mauve text.

- [x] **TASK-PO-30: Tests for Board highlight (data-focus follows chooser)**
      jsdom test: verify data-focus attribute changes with chooser state (in vs out).

- [x] **TASK-PO-31: Tests for App phase rendering with fake ApiClient**
      Project list, tasks grouped by spec, permission YES/NO/ALWAYS, progress cards rendering with fake fetch.

- [x] **TASK-PO-32: Tests for spell mode text building and sending**
      Unit test: spell mode builds text correctly with letters, BACK, SPACE, and sends on SEND selection.

- [x] **TASK-PO-33: Tests for Familiar import validation and summary**
      Unit test + fast-check property: validates import format, rejects payloads > 1MB, computes summary with phrase counts; property test verifies summary never throws and never exceeds 600 chars for any history.

- [x] **TASK-PO-34: Update TASKS.md with new task entries**
      Add TASK-PO-22 through TASK-PO-33 to .kiro/specs/possession-crew-app/TASKS.md.
