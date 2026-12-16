# Bounded storage inventory pilot (DB-20)

Read-only, local-only inventory of installed toolchains, versions, allow-listed caches and free disk on a consenting Windows PC. It answers three questions before DB-16: which toolchains exist more than once, how much space the known caches use (measured versus estimated), and which toolchains are candidates for builds on the Linux Alienware. It never moves, deletes, uninstalls or installs anything.

## Usage

- Run and save a snapshot: `node storage/inventory.mjs > storage/report.json`
- Print the report without saving: `node storage/inventory.mjs` (or `--json`, `--help`)
- Tests: `node storage/test.mjs` (synthetic helpers, fake file trees, one real temp folder, and a scrub check of `report.json` when present)
- Needs only Node.js built-ins (tested with Node v26.13.0). No package installs, no network, no admin rights. A full run took about 20-25 seconds on the reference PC; the limits below bound the work.

## What it does

1. Runs read-only version queries for known toolchain locations (for example `git --version`, `dotnet --list-sdks`, `rustup toolchain list`, `python --version`, `wsl -l -v`). Each probe has an 8 second timeout and a failed or missing tool becomes `version: null`, not a guessed value. It finds tools by checking standard Windows install locations, not by scanning PATH or the registry.
2. Reads free disk space for the system drive with `statfs`.
3. Sizes a fixed allow-list of toolchain install folders and cache folders with metadata only (`lstat`, `readdir`). It never reads file contents. The only tool file read is npm's own `package.json` to get its version.
4. Builds a summary with totals, duplicate installs or versions, Alienware build candidates, stay-local (Windows-only) components and unverified dependencies.

## Allow-list of sized folders

Install folders: `<programfiles>/Git`, `<programfiles>/nodejs`, `<programfiles>/dotnet`, `<programfiles>/PowerShell/7`, `<programfiles>/GitHub CLI`, `<programfiles>/Microsoft Visual Studio/<year>/<edition>`, `<programfiles(x86)>/Windows Kits/10`, `<drive>/msys64/ucrt64`, `<localappdata>/pnpm/bin`, `<localappdata>/Python/pythoncore-*`, `<localappdata>/Programs/Python/Python*`, `<localappdata>/Programs/GoSDK/go*`, `<programfiles>/Go`, `<localappdata>/Programs/Microsoft VS Code`, `<localappdata>/Programs/Ollama`, and the Freebuff Desktop bundles under `<localappdata>/Programs/@codebufffreebuff-desktop/resources/{git,node,bun}`.

Cache folders (only if present): `<home>/.nuget/packages`, `<home>/.cargo/registry`, `<home>/.cargo/git`, `<home>/.rustup/downloads`, `<localappdata>/npm-cache`, `<localappdata>/pnpm/store`, `<home>/.bun/install`, `<localappdata>/go-build`, `<home>/go/pkg/mod`, `<localappdata>/pip/cache`, `<home>/.gradle/caches`, `<home>/.ollama/models`.

The script never walks the whole home folder, the drive, credential stores or Windows itself. `rustup` toolchain files are counted as the Rust toolchain install (`<home>/.rustup/toolchains`), not as a cache. Other files in `<home>/.ollama` (keys, history, configuration) are never inspected or sized; only the `models` folder is measured. System components such as Windows PowerShell and WinGet, and the WSL virtual disk, are recorded as `skipped` with no size.

## How sizes are counted

- **measured**: every entry under the folder was visited within the caps, no symbolic link or junction was followed, no unreadable folder was found, and hardlinks could be identified. Hardlinked files are counted once using file-system `(device, inode)` pairs when the file system exposes them.
- **estimated**: the sum is incomplete and is a **lower bound**. Causes are recorded in `sizeNote`: `entry-cap`, `time-cap`, `total-budget`, `hardlink-identity-unavailable` or `partial-read`. A capped folder reports the bytes counted before the cap, not an invented total.
- **skipped**: the folder is absent, is not a directory, is a link, or the component is a system item that is deliberately not sized.

Sizes are logical file sizes (sum of `size`), not disk allocation: compression, sparse files and cluster slack are not modelled. Links and junctions are never followed, so a linked folder can make a measured size lower than what a file manager shows; the link count is in `walkSize` results and tests.

Caps per run: 200,000 entries per folder, 9 seconds per folder, 60 seconds of total sizing time. Large or slow folders are listed last so they cannot starve the rest.

## Privacy and safety

- Output never contains the user name, email addresses, home paths, absolute drive paths, environment variables or file contents. Known folders are replaced with `<home>`, `<localappdata>`, `<appdata>`, `<programfiles>`, `<programfiles(x86)>`, `<windows>`; other drive paths use `<drive>`; the user name becomes `<user>` and emails become `<email>`. Remaining backslashes are normalised to `/`.
- Every string in the report passes through the scrubber before printing.
- The tool contains no delete, move, install, uninstall or settings commands. It runs version queries, directory listings, metadata stats and `statfs` only. The single exception is `wsl -l -v`, which lists distros without starting one.

## Report fields

Top level: `version`, `generatedAt`, `notice`, `machine` (`platform`, `arch`, `logicalCpus`, `cpuModel`, `totalMemoryBytes`), `freeDisk` (`drive`, `totalBytes`, `freeBytes`, `usedBytes`), `platforms` (windows; wsl-linux when a distro is observed), `records`, `summary`, `limits`, `errors`.

Each record: `id`, `name`, `kind` (`toolchain | sdk | cache | runtime | tool | system`), `platform` (`windows | cross-platform | wsl-linux`), `capabilities`, `version` (or `null`), `location`, `measuredBytes`, `estimatedBytes`, `sizeMethod` (`measured | estimated | skipped`), optional `sizeNote`, `flags` (`stay-local`, `windows-only`, `alienware-candidate`, `app-bundled`), `notes`, and optional `details` (toolchains, targets, SDKs, runtimes, candidate reason and unverified items).

Summary: `freeDiskBytes`, `freeDiskTotalBytes`, `records`, `measuredBytes`, `estimatedBytes`, `measuredRecords`, `estimatedRecords`, `skippedRecords`, `byKind`, `duplicates` (`multiple-installs` or `multiple-versions`), `alienwareCandidates`, `stayLocal`, `unverifiedDependencies`.

## Limits and unknowns

- This pilot describes this Windows PC only. It does not query the Alienware, Legion, a phone or a synced copy.
- Linux-side toolchains in WSL Ubuntu were not probed; the distro was stopped and was not started. Candidate flags mean the toolchain has a known cross-platform build; they are not evidence that a Linux build was run.
- Cache discovery uses standard locations. Caches moved by environment variables or custom tool settings are not found.
- Version probes depend on PATH-independent standard install paths; a tool installed elsewhere is not listed.
- Duplicate detection compares capabilities and versions. It does not hash binaries or prove that two tools with different names are interchangeable.
- No storage is freed by this card. Every decision to move, reuse or delete a cache or duplicate belongs to a later card (DB-16 or a separate human decision).
