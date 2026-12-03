---
inclusion: always
---

# Repository structure

```
/.kiro/            specs/, steering/, hooks/, agents/, settings/mcp.json
/packages/planchette-core/   shared TypeScript library
/apps/seance/                web communication board (React, Cloudflare)
/apps/possession/            Kiro Crew app (UI + Node backend + agents + skills)
/benchmark/                  simulated-user harness, datasets, results
/hardware/arduino/           firmware for the one-button Arduino switch
/powers/planchette/          the Kiro power (board-building skill and steering)
/scripts/                    repo-wide tooling (check-text.mjs, etc.)
/Plan.md  /README.md  /LICENSE
```

`research/` is local only (gitignored). Do not create files there.

## Workspace names

| Folder                     | npm workspace name       |
| -------------------------- | ------------------------ |
| `packages/planchette-core` | `@planchette/core`       |
| `apps/seance`              | `@planchette/seance`     |
| `apps/possession`          | `@planchette/possession` |
| `benchmark`                | `benchmark`              |

## Dependency rule

Apps and benchmark depend on `@planchette/core`. Core never imports from apps or benchmark. This
boundary is one-way and must not be crossed.

## Naming conventions

- TypeScript source files: camelCase for modules, PascalCase for React components.
- CSS Modules: `ComponentName.module.css` co-located with the component.
- Test files: `*.test.ts` or `*.test.tsx` placed in the `tests/` subdirectory of each workspace,
  not co-located with source. Exception: React component tests may live beside the component if the
  workspace has no `tests/` dir yet.
- Board definitions: `apps/seance/src/boards/<id>.ts`, registered in `boards/index.ts`.
- Cloudflare Worker source: `apps/seance/worker/` (added in Tier 0.4).

## TypeScript config split

Each workspace has two tsconfig files:

| File                  | Purpose                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `tsconfig.json`       | Type-checking and editor support. `noEmit: true`. References `tsconfig.base.json`. |
| `tsconfig.build.json` | Compilation to `dist/`. Extends `tsconfig.json`. Used by the `build` script.       |

The root `tsconfig.check.json` references all workspace `tsconfig.json` files for the `typecheck`
script. The root `tsconfig.json` exists only for editor tooling.

## Where new code goes

- Core logic (signal processing, chooser, predictor, board runtime): `packages/planchette-core/src/`
- Seance React components and CSS: `apps/seance/src/`
- Cloudflare Worker routes: `apps/seance/worker/`
- Possession UI (React, ESM lib): `apps/possession/ui/src/`
- Possession Node backend: `apps/possession/backend/`
- Possession agents and skills: `apps/possession/agents/`, `apps/possession/skills/`
- Benchmark harness: `benchmark/src/`

## CI scripts (from root package.json)

```
npm run check         # check:text + format:check + typecheck + lint + test + build
npm run check:text    # no emojis, no em/en dashes (scripts/check-text.mjs)
npm run typecheck     # tsc -p tsconfig.check.json
npm run lint          # eslint .
npm run test          # vitest run (all workspaces)
npm run build         # build --workspaces --if-present
```

To run tests for core only: `npm run test --workspace @planchette/core`
