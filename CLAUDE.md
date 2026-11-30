# Dev Cockpit

Local dashboard for one developer. Implements `design/prototype/*.dc.html` (a copy of the design canvas; new design work is done on the canvas first, then mirrored here) exactly: nothing added, nothing dropped,
except the deviations approved in `spec/capability-map.md`. Use the `agent-skills:*` workflows, never `happypowerprocess:*`.

## Commands

```
npm run dev          # server :4000 + Vite :5173
npm run build        # shared → web → server
npm start            # built server on 127.0.0.1:4000 (DEMO=1 in .env shows the design's sample data)
npm test             # Vitest (node + web projects)
npm run test:e2e     # Playwright against the built app — run `npm run build` first
npm run typecheck
npm run lint         # eslint + prettier --check; fix formatting with `npx prettier --write .`
```

Definition of done for every change: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` all clean.

## Layout

- `packages/shared/src` — types and zod schemas shared by server and web (API contracts, realtime events). Imports use `.js` extensions.
- `apps/server/src/app.ts` — composition root: creates every service, registers every route, seeds demo data. New modules are wired here.
- `apps/server/src/modules/<id>/` — `<id>.service.ts`, `<id>.routes.ts`, `<id>.demo.ts`, tests next to sources. Imports use `.js` extensions.
- `apps/web/src/pages/<id>/` — `<Id>Content.tsx` (markup), `<id>.view.ts` (view model), `<Id>Page.tsx` (data + actions).
- `apps/web/src/components`, `apps/web/src/lib` — shared UI and helpers (`css()`, `useResource`, `api`, `ICONS`, design palette).
- `e2e/` — Playwright specs; `e2e/server.ts` starts the built server on a temp data folder.
- `spec/` — capability map and one spec per module. `tasks/` — plan and task list.

## Server conventions

- A service gets its dependencies in the constructor; routes only validate (zod) and call the service.
- Database access goes through `DbHandle.get()` on every use (the file can move at runtime). Never keep the connection or a prepared statement in a field.
- Each module exports its `Migration[]` with globally unique, sortable ids (`0003_<name>`); add them to `migrate(...)` in `app.ts`.
- After a write, publish a realtime event that carries the full new payload of the resource (`bus.publish('x.changed', payload)`); add the event type to `packages/shared/src/events.ts`.
- Anything that touches the OS (dialogs, terminals) goes through `SystemBridge`; anything time-dependent through `Clock`. Tests pass fakes.
- Demo mode (`config.demo`): in-memory database seeded from `<id>.demo.ts` with the prototype's sample data; no disk writes, no external calls, no native dialogs.
- Errors: throw an `Error` with `statusCode` (400/404) for user errors. Response shape is always `{ error: { code, message } }`.
- User-facing text is Vietnamese, copied verbatim from the prototype. Identifiers and comments are English.
- Secrets from `.env` never go into API responses, logs or realtime events.

## Porting a screen from the prototype

1. `node scripts/dc-to-jsx.mjs design/prototype/X.dc.html > draft.tsx` gives the `<main>` as JSX reading from a view object `v`.
2. Port `renderVals()` of the prototype's `<script>` to `x.view.ts`: a pure `buildXView(data, actions)` that returns the same field names. Keep every style string verbatim; styles go through `css('...')`.
3. Replace the prototype's hard-coded state with data from the API. The prototype's sample data becomes the demo seed on the server.
4. `XPage.tsx` loads data with `useResource(url, event)`, builds actions that call `api.*`, and renders `XContent`.
5. Replace the fixed "Đi tới mục" block with `<JumpNav targets=... />` (take ids, labels and colours from the prototype) and the outer `<main>` with `<PageMain>`.
6. Tests: view-model unit tests, and an e2e spec that checks the screen in demo mode (take a full-page screenshot into `test-results/`) and its main actions on real data.

`apps/web/src/pages/settings/` and `apps/server/src/modules/{storage,teams}/` are the reference implementation.

## Pitfalls

- In the Bash tool, a heredoc whose content contains backticks fails to parse. Create such files with the Write tool.
- `npx prettier --write` rewrites files; re-read a file before editing it afterwards.
- Run `npm test` from PowerShell. From Git Bash after `cd /e/...`, Vitest loads itself twice and every file fails with "failed to find the current suite" / "Invalid Chai property".
- Tests must never read or write the real `~/dev-cockpit`; use `makeTempHome()` / `startTestServer()`.
- Tests must never reach outside the process (Claude, `gh`, Atlassian, Outlook, toasts, terminals, dialogs). Unit tests pass fakes to `createApp`; `startTestServer()` sets `DEV_COCKPIT_OFFLINE=1` (`config.offline`), which swaps every external source for nothing and skips `.env`. A new external source must be the default only when `external` is true in `app.ts` (false in demo mode, offline, and under Vitest).
- `.npmrc` sets `ignore-scripts=true`: from `package-lock.json` npm ignores better-sqlite3's `gypfile: false` and a fresh `npm install` fails in `node-gyp`. A new dependency that needs its install script: `npm rebuild <package> --ignore-scripts=false`.
- A change to install or setup steps is checked on a fresh clone (`git clone` into a temp folder, then `npm install`, `npm run build`), not in this working copy: an existing `node_modules` hides install failures.
- The prototype files cannot be opened in a browser (`support.js` is missing). Fidelity is checked against their source.
