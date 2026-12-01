# Possession: Blink-Driven Kiro Agent Control

Drive the Kiro agent using a single switch or blink. Pick spec tasks, answer agent questions, and approve actions - all through a single-switch board powered by `@planchette/core`.

## Running Standalone

Development mode (no HMAC verification, no Crew gateway):

```bash
# From repository root
npm install
npm run build --workspace @planchette/possession

# Set required environment variables
export POSSESSION_DEV=1
export POSSESSION_ROOTS="/path/to/your/projects:/another/path"

# Run backend (serves UI and API on port 4600)
cd apps/possession
npm run dev
```

Then open `http://localhost:4600` in your browser.

## Running in Kiro Crew

Install the app in Kiro Crew:

```bash
# From the Crew dashboard or CLI
kiro crew install ./apps/possession
```

The app appears at `/apps/possession` in the Crew gateway.

## Configuration

Environment variables:

- `POSSESSION_DEV`: Set to `1` to skip HMAC verification (standalone mode only)
- `POSSESSION_ROOTS`: Semicolon (Windows) or colon (Unix) separated list of allowed project root directories
- `KIRO_CLI_PATH`: Path to `kiro-cli` executable (default: `kiro-cli`)
- `CREW_APP_SECRET`: HMAC secret for Crew gateway proxy (required in production)
- `PORT` or `KIROCREW_APP_PORT`: Backend port (default: 4600)

## Architecture

- **Backend** (`backend/`): Node.js HTTP server with ACP bridge to `kiro-cli acp`
- **UI** (`ui/`): React app using `@planchette/core` for single-switch board
- **Agent** (`agents/familiar.json`): Learns personal phrases from imported Seance logs
- **Skill** (`skills/caregiver-summary/`): Nightly priors rebuild and morning caregiver summary

## Controls

- **Space key**: SELECT (advance through groups, choose option)
- **Space long hold (1s)**: UNDO
- Blink mode (optional): requires camera permission, calibrated on first use

## Development

```bash
# Build backend and UI
npm run build --workspace @planchette/possession

# Run tests
npm run test --workspace @planchette/possession

# Type check
npm run typecheck
```

## License

MIT
