# Bounded inventory pilot (DB-22)

Read-only, local-only Git discovery for explicitly selected root folders. It reads Git metadata only, returns JSON-safe data, makes no network calls and never moves, deletes or uninstalls anything.

## Usage

- Module: `import {discover} from './inventory/discover.mjs'`; call `discover(roots, {maxDepth, maxCheckouts})`. `roots` is an array of selected directory paths.
- CLI: `node inventory/discover.mjs <selected-root> [...]` prints the report JSON.
- Tests: `node inventory/test.mjs` (or `node --test inventory/test.mjs`). Tests need Node and Git on PATH. They build synthetic repositories under the OS temp folder and remove them.

## What it walks

- Only the roots you pass. It does not scan the home folder, credential stores or anything outside those roots.
- Hidden folders (leading dot) and skipped folders (`node_modules`, `venv`, `__pycache__`, `AppData`, `Library`, credential stores and similar) are not entered. Symbolic links are not followed.
- It refuses a root that is the home folder or an ancestor of it, a filesystem root, or a path inside a credential or Git internal store (`.ssh`, `.gnupg`, `.aws`, `.config`, `.git`, ...).
- When it finds a checkout it records it and does not walk inside it.
- Defaults: depth 5 folders below a root, at most 500 checkouts, Git command timeout 8 seconds. `truncated` marks a limited scan.

## Report

Top level: `version`, `generatedAt`, `roots[]` (`index`, `name`, `status` = `scanned | missing | not-directory | unreadable | refused | skipped`, `checkouts`, `truncated`), `checkouts[]`, `errors[]` (`rootIndex`, `code`, `scope`; never paths).

Each checkout: `rootIndex`, `relativePath` (relative to its root, `''` when the root is the checkout), `name`, `repoId`, `checkoutId`, `branch` (`null` when detached), `detached`, `head` (commit id or `null` before the first commit), `dirty` (tracked changes), `untracked`, `trackedChanges`, `untrackedFiles`, `upstream` (tracking branch or `null`), `unpushedCommits` (`null` when no upstream resolves), `lastCommitAt`, `lastActivityAt`, `observedAt`.

Output never contains absolute paths, home folder paths, user names, emails or remote URLs. Unknown values are `null`, never guessed. `lastActivityAt` is the latest of the last commit time and Git metadata file times.

## Identity

- `repoId` (`r-` + 20 hex): hash of the sorted root commit ids reachable from `HEAD`. Clones and forks of the same history share it. With no commit it falls back to a hash of the `origin` URL (`u-` + 20 hex); with neither it is `null`.
- `checkoutId` (`c-` + 20 hex): combines `repoId`, the worktree name and a path-free fingerprint of the physical checkout folder (file-system id). Two clones get distinct ids. Moving or renaming a checkout on the same volume keeps its id. Copying it creates a new checkout instance. A linked worktree gets its own id.
- A checkout is reported once even when selected roots overlap. The same state gives the same checkouts and ids; only `generatedAt`, `observedAt` and activity times can change.

## Limits

- Read-only pilot for DB-08. It does not inspect project files, validate code, fetch remotes, measure disk use, find duplicate toolchains or change any machine.
- Needs Git with `status --porcelain=v2 --branch` and `rev-parse --path-format` (Git 2.31 or newer). No npm packages.
