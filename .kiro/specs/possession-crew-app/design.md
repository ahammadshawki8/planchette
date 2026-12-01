# Possession Crew App: Design

## Module Layout

```
apps/possession/
├── app.json                      # Crew app manifest
├── package.json                  # Scripts: build, dev, test
├── tsconfig.json                 # Type-checking config
├── tsconfig.build.json           # Build config
├── backend/
│   ├── src/
│   │   ├── server.ts             # HTTP server + HMAC middleware
│   │   ├── acp/
│   │   │   ├── AcpClient.ts      # JSON-RPC client, process spawn
│   │   │   ├── SessionManager.ts # Session lifecycle, prompt queue
│   │   │   └── types.ts          # ACP protocol types
│   │   ├── tasks/
│   │   │   └── TaskParser.ts     # Parse .kiro/specs/*/tasks.md
│   │   └── util/
│   │       ├── hmac.ts           # HMAC verification
│   │       └── paths.ts          # Path validation against allow-list
│   └── dist/                     # Compiled output
│       └── server.js             # Entry point for Crew
├── ui/
│   ├── src/
│   │   ├── index.tsx             # Library entry: export mount(el, ctx)
│   │   ├── dev.tsx               # Standalone dev entry
│   │   ├── tokens.css            # Design tokens from Seance
│   │   ├── App.tsx               # Main board component
│   │   ├── components/
│   │   │   ├── Board.tsx         # Board with chooser integration
│   │   │   ├── ProgressCard.tsx  # Agent activity cards
│   │   │   └── LiveRegion.tsx    # Screen reader announcements
│   │   └── api/
│   │       └── client.ts         # API wrapper (Crew ctx or fetch)
│   ├── index.html                # Standalone dev entry
│   ├── vite.config.ts            # Library build + dev mode
│   └── dist/
│       └── index.mjs             # ESM library bundle
├── agents/
│   └── familiar.json             # Agent manifest
├── skills/
│   └── caregiver-summary/
│       └── SKILL.md              # Skill definition
└── tests/
    ├── AcpClient.test.ts         # Unit tests with fake process
    ├── TaskParser.test.ts        # Property tests
    └── Board.test.tsx            # UI tests with jsdom
```

## ACP Sequence Diagram

```
UI Board              Backend Server       ACP Client         kiro-cli acp         Kiro Agent
   |                       |                    |                    |                    |
   | POST /api/session     |                    |                    |                    |
   |---------------------->|                    |                    |                    |
   |                       | spawn process      |                    |                    |
   |                       |------------------->|                    |                    |
   |                       |                    | exec kiro-cli acp  |                    |
   |                       |                    |------------------->|                    |
   |                       |                    |                    | start agent engine |
   |                       |                    |                    |------------------->|
   |                       |                    | {id, method: initialize, params} |      |
   |                       |                    |==========================================>|
   |                       |                    | {id, result: {agentCapabilities, ...}}   |
   |                       |                    |<==========================================|
   |                       |                    | {id, method: session/new, params: {...}} |
   |                       |                    |==========================================>|
   |                       |                    | {id, result: {sessionId}}                |
   |                       |                    |<==========================================|
   |                       | session ready      |                    |                    |
   |                       |<-------------------|                    |                    |
   | {sessionId}           |                    |                    |                    |
   |<----------------------|                    |                    |                    |
   |                       |                    |                    |                    |
   | POST /api/prompt      |                    |                    |                    |
   | {taskId: "TASK-PO-1"} |                    |                    |                    |
   |---------------------->|                    |                    |                    |
   |                       | enqueue prompt     |                    |                    |
   |                       |------------------->|                    |                    |
   |                       |                    | {id, method: session/prompt, params}     |
   |                       |                    |==========================================>|
   |                       |                    |                    |                    |
   |                       |                    | notification: session/update (chunks)    |
   |                       |                    |<==========================================|
   |                       | SSE: agent_message |                    |                    |
   |<----------------------------------------------|                    |                    |
   |                       |                    |                    |                    |
   |                       |                    | notification: session/update (tool_call) |
   |                       |                    |<==========================================|
   |                       | SSE: tool_call     |                    |                    |
   |<----------------------------------------------|                    |                    |
   |                       |                    |                    |                    |
   |                       |                    | request: session/request_permission      |
   |                       |                    |<==========================================|
   |                       | store pending req  |                    |                    |
   |                       |<-------------------|                    |                    |
   |                       | SSE: permission_req|                    |                    |
   |<----------------------------------------------|                    |                    |
   |                       |                    |                    |                    |
   | [Board shows YES/NO]  |                    |                    |                    |
   |                       |                    |                    |                    |
   | POST /api/permission  |                    |                    |                    |
   | {requestId, optionId} |                    |                    |                    |
   |---------------------->|                    |                    |                    |
   |                       | resolve pending    |                    |                    |
   |                       |------------------->|                    |                    |
   |                       |                    | {id, result: {outcome: {outcome, optionId}}}|
   |                       |                    |==========================================>|
   |                       |                    |                    |                    |
   |                       |                    | {id, result: {stopReason}} (turn ends)   |
   |                       |                    |<==========================================|
   |                       | SSE: turn_complete |                    |                    |
   |<----------------------------------------------|                    |                    |
```

Legend:

- `|-------->|` synchronous call within process
- `|========>|` JSON-RPC over stdio (newline-delimited)
- `|<--------` SSE event stream

## Board State Mapping

| Board State          | Options Displayed                                                     |
| -------------------- | --------------------------------------------------------------------- |
| No session           | List of configured project folders from GET /api/projects             |
| Session idle         | Open tasks from GET /api/tasks + "Ask Kiro something" + "Cancel turn" |
| Agent working        | Progress cards (readonly, with agent text chunks merged)              |
| Permission requested | YES (allow_once), NO (reject_once), ALWAYS (if offered)               |
| Agent question       | Predicted replies: "Yes", "No", "Continue", "Stop" + "Spell it"       |
| Spell it mode        | Letter row using MixturePredictor with dev phrases corpus             |

## Error Handling Table

| Error Condition              | Backend Response           | UI Display                            |
| ---------------------------- | -------------------------- | ------------------------------------- |
| Path outside allow-list      | 403 Forbidden              | "Project path not allowed"            |
| Invalid HMAC signature       | 401 Unauthorized           | "Authentication failed"               |
| ACP process crash            | Restart process, log error | "Agent disconnected, reconnecting..." |
| Unknown agent request method | JSON-RPC error -32601      | (transparent to UI)                   |
| Session/prompt timeout       | 504 Gateway Timeout        | "Agent did not respond"               |
| Malformed tasks.md           | Return empty task list     | "No tasks found"                      |
| Crew secret missing in prod  | 500 Internal Server Error  | "Configuration error"                 |

## Port and Secret Resolution

The backend reads configuration in this order:

1. Port:
   - env PORT
   - env KIROCREW_APP_PORT
   - argv --port
   - default 4600

2. Secret (for HMAC):
   - env CREW_APP_SECRET
   - file ~/.kiro/crew/apps/possession/.app_secret
   - Skip verification if POSSESSION_DEV=1

3. Kiro CLI path:
   - env KIRO_CLI_PATH
   - default "kiro-cli"

4. Project roots allow-list:
   - env POSSESSION_ROOTS (';' or ':' separated)
   - default: none (reject all)

## Correctness Properties

### P-PO-1: Request-Response Pairing

For every ACP agent-to-client request with id N, exactly one of these is sent:

- `{id: N, result: {...}}`
- `{id: N, error: {code, message}}`

Failure to respond causes agent hang.

### P-PO-2: Permission Approval Gate

The sequence `permission_request -> user_selects_option -> permission_response` is atomic. No response is sent until POST /api/permission with valid optionId is received.

### P-PO-3: Session Singleton

For a given projectPath, SessionManager returns the same sessionId on repeated POST /api/session calls.

### P-PO-4: HMAC Timing Safety

Timestamp in X-Crew-Proxy header is checked: `Math.abs(now - timestamp) <= 60000` before HMAC validation.

### P-PO-5: Graceful ACP Restart

On ACP process exit (crash or error), AcpClient:

1. Emits error event to SessionManager
2. Cleans up stdio streams
3. Waits 1 second
4. Re-spawns process
5. Re-initializes protocol
6. Surfaces error to UI via SSE event

### P-PO-6: Parser Never Throws

TaskParser.parse(markdown) never throws. It returns `[]` for malformed input.

### P-PO-7: Path Traversal Prevention

Before accepting projectPath:

```typescript
const normalized = path.resolve(projectPath);
const allowed = ROOTS.some((root) => normalized.startsWith(path.resolve(root)));
if (!allowed) throw new ForbiddenError();
```
