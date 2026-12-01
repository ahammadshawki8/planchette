# Possession Crew App: Requirements

## Overview

Possession is a Kiro Crew app that lets a developer drive the Kiro agent using a single switch or blink. The user picks spec tasks, answers agent questions, and approves or rejects actions - all through a single-switch board powered by `@planchette/core`.

## Functional Requirements

### REQ-PO-1: Crew App Manifest

The app must provide a valid `app.json` manifest at `apps/possession/app.json` containing:

- App metadata: name (kebab-case), version (semver), displayName, description, author, license, tags
- Platform support: os array with macos, linux, windows
- UI configuration: entry point (ui/dist/index.mjs), pages with route, label, and icon
- Backend configuration: entryPoint (backend/dist/server.js), type (node), port (auto), healthCheck (/health)
- Agents: reference to agents/familiar.json
- Skills: reference to skills/caregiver-summary
- Crons: familiar-nightly (3 AM) and familiar-morning (8 AM) with associated messages and agent
- Permissions: api access to /apps/possession/api

### REQ-PO-2: ACP Client

The backend must implement an ACP (Agent Client Protocol) client that:

- Spawns `kiro-cli acp --agent-engine v3` using the executable path from env KIRO_CLI_PATH (default "kiro-cli")
- Communicates via newline-delimited JSON-RPC 2.0 on stdio
- Handles initialize, session/new, session/prompt requests
- Processes session/update notifications (message chunks, tool calls, permission requests)
- Handles session/request_permission agent-to-client requests and responds with selected outcomes
- Auto-replies with JSON-RPC error -32601 to unknown agent requests
- Maintains a pending request map with timeouts
- Restarts on crash with clean shutdown support

### REQ-PO-3: Session Management

The backend must:

- Maintain one active session per chosen project folder
- Queue prompts when a session is active
- Support session cancellation
- Validate project paths against configured allow-list (env POSSESSION_ROOTS)

### REQ-PO-4: Spec Task Parser

The backend must parse `.kiro/specs/*/tasks.md` files and:

- Extract open tasks matching pattern `- [ ] **TASK-...: title**`
- Return task list with spec name and id
- Never throw on arbitrary markdown input
- Round-trip: parse(render(tasks)) must preserve task structure

### REQ-PO-5: HTTP API

The backend must expose JSON + SSE (with polling fallback) API:

- GET /health: health check endpoint
- GET /api/projects: list of configured project roots
- POST /api/session: create session with { projectPath }
- GET /api/tasks: list open spec tasks for active session
- POST /api/prompt: send prompt with { text } or { taskId }
- POST /api/permission: respond to permission request with { requestId, optionId }
- POST /api/cancel: cancel active session
- GET /api/events: SSE stream or polling with ?since=seq parameter
- Verify HMAC signature on all /api routes (except in POSSESSION_DEV=1 mode)

### REQ-PO-6: HMAC Verification

The backend must verify Crew gateway proxy signatures:

- Header format: X-Crew-Proxy: timestamp:hmac-sha256
- HMAC over: timestamp:METHOD:/api/path[?query]:sha256hex(body)
- Key from env CREW_APP_SECRET or ~/.kiro/crew/apps/possession/.app_secret
- Accept hex or base64 digests
- Reject requests with timestamp > 60 seconds old
- Skip verification only when POSSESSION_DEV=1

### REQ-PO-7: UI Board

The UI must implement a single-switch board that:

- Uses @planchette/core (KeyboardAdapter on Space by default, BlinkAdapter optional)
- Implements chooser scanning with dwell, undo (long hold), two-step confirm
- Displays state-dependent options:
  - Project list when no session
  - Open spec tasks plus "Ask Kiro something" and "Cancel turn" when session active
  - Progress cards while agent is working
  - Permission requests as YES/NO/ALWAYS options (using offered optionIds only)
  - Agent questions with predicted replies: "Yes", "No", "Continue", "Stop", plus "Spell it" mode
- Uses spooky night-and-ember design tokens from Seance
- Every option is a real button (pointer and keyboard Enter)
- Visible focus, live region announcements
- Respects reduced motion and calm mode
- No flashing or seizure-inducing effects

### REQ-PO-8: UI Standalone Mode

The UI must:

- Export mount(el, ctx) function when built as ESM library
- Support standalone dev mode with index.html entry
- Use Crew ctx.fetch when mounted in Crew, plain fetch to same origin in standalone
- Mark react, react-dom, react/jsx-runtime, lucide-react, @kirocrew/app-sdk as externals in library build

### REQ-PO-9: Familiar Agent

The agent (agents/familiar.json) must:

- Use model: 'auto'
- Provide description and prompt for learning personal phrases
- Reference @kirocrew-core tools

### REQ-PO-10: Caregiver Summary Skill

The skill (skills/caregiver-summary/SKILL.md) must:

- Accept imported Seance JSON export: { history: [{ text, atMs }] }
- Generate nightly personal phrase priors JSON
- Generate morning caregiver summary (kind, short, no medical claims)
- Send summary to configured Crew channel or write to app data dir and dashboard

## Non-Functional Requirements

### REQ-PO-11: Security

- Never log prompt file contents or secrets
- Validate all paths against allow-list
- Reject paths outside configured roots
- HMAC verify all API requests in production mode

### REQ-PO-12: Testing

- Unit tests for AcpClient with fake child process (no real kiro-cli)
- Property test: spec task parser round-trips and never throws
- All tests run in Vitest project "possession"
- UI tests use jsdom environment (via `// @vitest-environment jsdom` comment)

### REQ-PO-13: Code Quality

- Strict TypeScript with noUncheckedIndexedAccess, exactOptionalPropertyTypes
- Use `import type` for type-only imports
- typescript-eslint type-checked rules enabled
- Prettier formatted
- fast-check 4 API for property tests
- ASCII only, no emojis, no em/en dashes

### REQ-PO-14: Build and Scripts

package.json scripts must include:

- build: compile both backend and ui
- dev: standalone mode (POSSESSION_DEV=1, backend on port 4600 serving ui/dist and API)
- test: run all tests in possession project

## Correctness Properties

### P-PO-1: ACP Protocol Safety

Every agent-to-client request with an id receives exactly one response (result or error), or the agent hangs.

### P-PO-2: Permission Safety

No permission approval is sent without explicit user board selection. No auto-approval, no default-yes.

### P-PO-3: Path Safety

All project paths are validated against POSSESSION_ROOTS allow-list. Paths outside the list are rejected with error.

### P-PO-4: Parser Robustness

The spec task parser never throws on arbitrary markdown. It returns empty array on malformed input.

### P-PO-5: HMAC Security

In production mode (POSSESSION_DEV != 1), all API requests without valid HMAC signature within 60s window are rejected with 401.

### P-PO-6: Session Isolation

Only one active session exists per project folder. New session requests for same project reuse existing session.

### P-PO-7: Graceful Degradation

When ACP process crashes, the backend restarts it and surfaces error to UI. UI remains operable and shows error state.
