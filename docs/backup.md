# Coordinator state backup

The delivery coordinator keeps its private ledger under `.git/deebuff` on this PC. Git does not track that folder. Use these commands to save it, check a saved copy and put it back after a crash or a bad edit.

## What is saved

Only these top-level regular files, when present:

- `queue.json` (delivery ledger and audit events)
- `build-queue.json` (feature build queue)
- `workspace.json` (project inbox projects and jobs)
- `projects.json` (last local project scan)
- `pulse.json` (local review history)
- `deferred-parser.json` (deferred brief)

The backup adds a `manifest.json` with byte sizes and SHA-256 checksums.

## What is not saved

- Job checkouts under `.git/deebuff/jobs` and worker folders.
- Device pairing material and credentials under LocalAppData (keys, curl profiles, reports).
- `remote.json` (tunnel host and ID) and `legion.json` (legacy connectivity record).
- Any other file, subfolder or symlink in `.git/deebuff`.
- Git history or working-tree files. This is not a Git backup.

Ledger notes, reports and job text can be private. Keep every backup in a private folder. Never commit a backup or send it to another person or service.

## Commands

Run from the repository root.

```sh
node app/backup.mjs create <target> [--source <stateDir>]
node app/backup.mjs verify <backupDir>
node app/backup.mjs restore <backupDir> [--source <stateDir>] [--force]
```

- `create` writes the allowed files and `manifest.json` into a new empty folder. It refuses a non-empty folder or a source folder with none of the allowed files. Without `--source` it reads `<repo>/.git/deebuff`.
- `verify` checks the manifest, every checksum and size, and rejects extra or missing entries. It prints a PASS line and exits with code 0 only when the copy is intact.
- `restore` verifies first, then writes into the state folder. It refuses if any allowed file already exists there unless you add `--force`. It never copies `manifest.json` into the state folder and never writes through a symlink.

## Recovery steps

1. Stop the coordinator and project services first: close the Deebuff server windows and stop `node app/server.mjs` and the project service process. Do not run two coordinators on the same state.
2. Check the copy: `node app/backup.mjs verify <backupDir>`.
3. Restore: `node app/backup.mjs restore <backupDir> --force` when state files already exist.
4. Check the ledger against Git: run `node dispatch.mjs list`, `node dispatch.mjs board` and `git status`. If a commit landed after the backup, review the latest history before replaying or claiming work.
5. Start the services again and confirm the board loads.

## Limits

- This is same-host coordinator state only. It does not move state between PCs or back up paired device folders.
- There is one backup at a time; it does not keep versions. Make a new backup before risky changes.
- Restoring rewrites state files. It does not stop servers, inspect checkouts or merge Git history.
- Test the commands with `node app/backup.test.mjs` in a temporary folder. The test never reads or writes the live `.git/deebuff`.
