# Storage inventory report (DB-20)

Snapshot from `storage/report.json`, generated 2026-12-16T02:50:56.106Z on the Windows coordinator PC (12th Gen Intel Core i7-12700KF, 20 logical CPUs, 31.82 GB RAM). Sizes use 1 KB = 1024 bytes. This was a read-only inventory: nothing was moved, deleted, uninstalled, installed or reconfigured.

## Headline

- **Free disk: 28.05 GB of 930.45 GB (3.0% free; 902.39 GB used).** Space is tight; caches matter.
- **Measured: 56.07 GB** across 28 records (11 toolchains, 2 SDKs, 4 tools, 1 runtime, 10 caches, 1 system record skipped; Windows PowerShell, WinGet and WSL are the 3 skipped records).
- **Estimated: at least 37.46 GB** for one cache, the Go build cache, which hit the entry cap. The real size is higher than the estimate; it was not guessed.
- No provider account, file content, credential or user path appears in this report.

## Totals by kind

| Kind | Records | Measured | Estimated (lower bound) |
| --- | ---: | ---: | ---: |
| toolchain | 11 | 9.46 GB | 0 B |
| sdk | 2 | 3.25 GB | 0 B |
| tool | 4 | 1.28 GB | 0 B |
| runtime | 2 | 3.29 GB | 0 B (WSL not sized) |
| system | 1 | 0 B (WinGet not sized) | 0 B |
| cache | 12 | 38.79 GB | 37.46 GB |
| **Total** | **32** | **56.07 GB** | **37.46 GB** |

The measured total includes 22.83 GB of Ollama model weights and 3.29 GB for the Ollama app. Application-bundled Freebuff Desktop copies (Git 363.6 MB, Node.js 89.7 MB, Bun 164.2 MB) are included and marked `app-bundled`.

## Installed toolchains, SDKs, tools and runtimes

| Name | Version | Platform | Flags | Size | How measured |
| --- | --- | --- | --- | ---: | --- |
| Git | 2.56.0.windows.4 | cross-platform | alienware-candidate | 344.1 MB | measured |
| Git (Freebuff Desktop bundle) | 2.56.0.windows.2 | cross-platform | app-bundled | 363.6 MB | measured |
| Node.js | v26.13.0 (npm 11.20.0) | cross-platform | alienware-candidate | 107.4 MB | measured |
| Node.js (Freebuff Desktop bundle) | v24.22.3 | cross-platform | app-bundled | 89.7 MB | measured |
| Bun (Freebuff Desktop bundle) | 1.4.2 | cross-platform | app-bundled | 164.2 MB | measured |
| pnpm | 12.16.1 | cross-platform | alienware-candidate | 19.2 KB (bin only) | measured |
| Python | 3.14.7 (pip 26.2.1) | cross-platform | alienware-candidate | 303.7 MB | measured |
| Rust | 1.100.1 (cargo 1.100.1) | cross-platform | alienware-candidate | 4.38 GB | measured |
| Go | 1.27.4 windows/amd64 | cross-platform | alienware-candidate | 235.9 MB | measured |
| .NET SDK | 11.0.101 | cross-platform | alienware-candidate | 1.58 GB | measured |
| PowerShell 7 | 7.6.11 | cross-platform (Windows build) | - | 283.5 MB | measured |
| Windows PowerShell 5.1 | 5.1.26100.10248 | windows | stay-local, windows-only | not sized | skipped |
| MSVC Build Tools (Visual Studio 2022 Community) | 14.44.35207 | windows | stay-local, windows-only | 2.69 GB | measured |
| Windows SDK | 10.0.26100.0 | windows | stay-local, windows-only | 1.67 GB | measured |
| MSYS2 UCRT64 toolchain (GCC 16.2.0, Python 3.14.10) | 16.2.0 | windows | stay-local, windows-only | 835.5 MB | measured |
| GitHub CLI | 2.105.0 | cross-platform | - | 40.0 MB | measured |
| WinGet | 1.30.320 | windows | stay-local, windows-only | not sized | skipped (alias) |
| Visual Studio Code | 1.150.0 | cross-platform | - | 989.2 MB | measured |
| Ollama | 0.40.19 (client) | cross-platform | - | 3.29 GB | measured |
| WSL 2 | 2 (Ubuntu, Stopped) | wsl-linux | - | not sized | skipped |

Rust details: toolchains `stable` (1.100.1), `1.100` (1.100.1), `1.99.0`, `1.66.1`; installed targets `x86_64-pc-windows-msvc` and `wasm32-unknown-unknown`; no Linux target. .NET details: SDKs 10.0.405 and 11.0.101; runtimes Microsoft.AspNetCore.App, Microsoft.NETCore.App and Microsoft.WindowsDesktop.App at 10.0.16 and 11.0.1. Go 1.27.4 is installed under `<localappdata>/Programs/GoSDK/go1.27.4/go` (a user-profile install) as record `go-go1-27-4`; its 235.9 MB covers the `go` folder only.

## Caches (allow-list only)

| Cache | Location | Size | How measured |
| --- | --- | ---: | --- |
| NuGet packages | `<home>/.nuget/packages` | 4.52 GB | measured |
| Cargo registry | `<home>/.cargo/registry` | 3.42 GB | measured |
| Cargo git | `<home>/.cargo/git` | 8.8 MB | measured |
| rustup downloads | `<home>/.rustup/downloads` | 0 B | measured |
| npm cache | `<localappdata>/npm-cache` | 1.57 GB | measured |
| pnpm content store | `<localappdata>/pnpm/store` | 667.9 MB | measured |
| Bun install cache | `<home>/.bun/install` | 1.09 GB | measured |
| Go module cache | `<home>/go/pkg/mod` | 1.15 GB | measured |
| Go build cache | `<localappdata>/go-build` | at least 37.46 GB | estimated (entry cap of 200,000) |
| pip cache | `<localappdata>/pip/cache` | 64.2 MB | measured |
| Gradle cache | `<home>/.gradle/caches` | 3.48 GB | measured |
| Ollama model weights | `<home>/.ollama/models` | 22.83 GB | measured |

The Go build cache is by far the largest cache (at least 37.46 GB counted before the cap; the real value is higher) and the largest single reclaimable candidate if Go is still used. The Gradle cache (3.48 GB) has no Java executable on PATH; treat it as unverified/orphaned. Nothing was deleted or cleaned.

## Duplicate or overlapping toolchains

| Capability | Finding | Evidence |
| --- | --- | --- |
| git | 2 installs | Git 2.56.0.windows.4 (`<programfiles>/Git`, 344.1 MB) and Freebuff-bundled Git 2.56.0.windows.2 (`<localappdata>/.../resources/git`, 363.6 MB) |
| node | 2 installs | System Node.js v26.13.0 (107.4 MB) and Freebuff-bundled Node.js v24.22.3 (89.7 MB); different major versions |
| python | 2 installs | User Python 3.14.7 64-bit (`<localappdata>/Python/pythoncore-3.14-64`, 303.7 MB) and MSYS2 UCRT64 Python 3.14.10 (inside the 835.5 MB MSYS2 folder) |
| c, c++ | 2 toolchains | MSVC Build Tools 14.44.35207 (2.69 GB) and MSYS2 UCRT64 GCC 16.2.0 (835.5 MB). Both target Windows; keep both unless one is proven unused |
| rust | 4 toolchains in one rustup | `stable` and `1.100` both resolve to 1.100.1 (duplicate), plus older 1.99.0 and 1.66.1; no Linux target installed |
| dotnet | 2 SDKs, 6 runtimes | SDKs 10.0.405 and 11.0.101; shared runtimes 10.0.16 and 11.0.1 |
| bun | 1 install (no duplicate) | Only the Freebuff-bundled Bun 1.4.2; app-managed |
| go | 1 install (no duplicate) | Go 1.27.4 under `<localappdata>/Programs/GoSDK/go1.27.4/go` (user-profile install, not Program Files; 235.9 MB) |

The two Freebuff Desktop copies (Git, Node.js, Bun) are managed by the app. They are reported so they are not mistaken for separate user installs; do not remove them by hand.

## Alienware build candidates

Candidate means the toolchain has a known cross-platform/Linux build. No Linux build was run.

| Candidate | Version | Reason | Unverified dependency |
| --- | --- | --- | --- |
| Git | 2.56.0.windows.4 | Cross-platform version control | Linux Git build not run on the Alienware |
| Node.js (+ npm 11.20.0) | v26.13.0 | Cross-platform JavaScript runtime | Linux build and version parity not run |
| pnpm | 12.16.1 | Cross-platform package manager | Linux build not run |
| Python | 3.14.7 | Cross-platform runtime | Linux build and package set not run |
| Rust | 1.100.1 | Cross-platform toolchain; cargo can target Linux | Installed toolchains are MSVC/Windows only; no Linux target installed; linking needs MSVC + Windows SDK (stay local) |
| Go | 1.27.4 | Cross-platform toolchain; Go supports Linux builds | Linux Go build and cross-compile not run on the Alienware |
| .NET SDK | 11.0.101 (also 10.0.405) | Cross-platform console/library builds | `Microsoft.WindowsDesktop.App` runtime is Windows-only; Linux build not run |

WSL 2 Ubuntu is installed on this PC (observed via `wsl -l -v`, state Stopped). It was not started, so Linux-side toolchains in the distro are unverified.

## Kept local (Windows-only)

- Windows PowerShell 5.1 (5.1.26100.10248) - part of Windows, not sized.
- MSVC Build Tools 14.44.35207 (Visual Studio 2022 Community) - Windows linking; needed by the installed Rust MSVC toolchains.
- Windows SDK 10.0.26100.0 - Windows headers and libraries.
- MSYS2 UCRT64 toolchain (GCC 16.2.0, Python 3.14.10) - produces native Windows binaries.
- WinGet 1.30.320 - Windows package manager alias, not sized and not used.
- `.NET WindowsDesktop.App` runtime 10.0.16 and 11.0.1 - Windows desktop apps stay local.
- Windows settings and profiles for all toolchains stay on this PC; only build workloads are candidates to move.

## Unverified and open items

- No Linux build was run on the Alienware. WSL 2 Ubuntu is installed but was Stopped and was not started or inspected.
- Rust has no Linux target, and its MSVC toolchains depend on the local MSVC Build Tools and Windows SDK.
- The Gradle cache (3.48 GB) has no java executable on PATH. Owner toolchain unverified; no cleanup without a separate decision.
- Go build cache size is a lower bound (estimated, entry cap hit at 200,000 entries / 9 s).
- Ollama 0.40.19 is the client version; no running Ollama server was verified. Model weights are 22.83 GB.
- PowerShell 7.6.11 is installed as a Windows build; Linux `pwsh` behavior was not checked.
- Sizes are logical file sizes from metadata, not disk allocation. Compression, sparse files and cluster slack are not modelled. Links and junctions are never followed; hardlinks are deduplicated when the file system exposes inode identity.
- The pilot covers this Windows PC only. The Alienware, Legion and phone were not scanned.

## Method and limits

See `storage/README.md`. The code is in `storage/inventory.mjs`; checks are in `storage/test.mjs` (`node storage/test.mjs`, 10 tests, exit 0). Reproduce this snapshot with `node storage/inventory.mjs > storage/report.json` (about 20-25 s here). The tool contains no delete, move, install or uninstall commands and makes no network calls.
