# Deebuff

Local-first project companion for home PCs. Deebuff pairs your machines around one local
coordinator so you can recover unfinished work, make one decision at a time, and verify
every change.

**Public site:** [dee-zj4175.freebuff.site](https://dee-zj4175.freebuff.site) — a static
showcase with an interactive weekend board that uses fictional data.

## Run locally

On Windows, `Start Deebuff.cmd` starts the local services and opens the Control room and
project inbox at `http://127.0.0.1:47830/`. The delivery board listens on
`http://127.0.0.1:47831/`. Both services bind to loopback only. Keep the coordinator host
awake while paired devices use a transfer window.

- `node app/server.mjs` — Mission Control and delivery board on `http://127.0.0.1:47831/`.
- `node app/projects.mjs` — Control room and project inbox on `http://127.0.0.1:47830/`.
- `Start Studio.cmd` — open Studio at `http://127.0.0.1:47829/` for the paired Alienware workspace.
- `Deebuff Desktop.cmd` / `Deebuff CLI.cmd` — open the native Windows Deck for paired Desktop profiles or isolated CLI profiles. The CLI Deck uses the selected project folder under `C:\project\freebuff\local` and shows it in the window title.
- `app/picker/Projects.cmd` — choose, filter or create a local project folder, then open it in the CLI Deck.
- `node dispatch.mjs board` — rebuild `progress.html` from the local claim ledger.
- `node fixtures/weekend/validate.mjs` — check the fictional weekend fixture.

## Site

The public site lives in `site/`. It is a single static page with an interactive weekend
board built from the fictional `fixtures/weekend/weekend.json` fixture. It has no backend,
no sign-in, no tracking and no external requests. See [site/README.md](site/README.md) for
local testing, checks and deploy steps.

## Checks

- `npm test` — coordinator, bridge, server, project inbox, workspace, backup, modules,
  updates, builds, pulse, weekend fixture and inventory checks.
- `npm run test:devices` — device pairing tests on loopback.
- `npm run test:studio` — Studio checks.
- `npm run test:deck` — native Deck unit tests (Rust release build).
- `npm run test:picker` — fictional project picker tests (Windows PowerShell 5.1).

Hardware cards (02, 03, 12, 16, 19) need real human observations on the two paired PCs.
Simulated results never count as device tests.

## Docs

- [delivery.md](delivery.md) — operator guide for the coordinator, paired devices, project
  inbox and public site.
- [SPEC.md](SPEC.md) — product, delivery and release-gate spec.
- [site/README.md](site/README.md) — public site layout, local test and deploy steps.
- [docs/backup.md](docs/backup.md) — private coordinator backup and restore.
- [fixtures/weekend/README.md](fixtures/weekend/README.md) — fictional weekend data used by
  the demo.
- [AGENTS.md](AGENTS.md) — delivery rules for workers and the coordinator.
