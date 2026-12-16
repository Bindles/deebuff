# GPUI desktop slice · workload spec (DB-06)

No GPUI binary was built or run for DB-06. This folder holds the identical workload spec and metric definitions so a later card with a runnable GPUI environment can measure the same thing.

## Why it is missing

- `rustc` and `cargo` exist on the measurement PC, and the local cargo cache lists gpui crates (`gpui-0.2.2`, `gpui-0.3.0` and related crates).
- Offline dependency resolution for a fresh `gpui = "=0.3.0"` crate fails with network disabled: cargo stops before compiling with `failed to download fontconfig-parser v0.5.9`.
- The card forbids network access and package/crate installation, so no crate was fetched and no GPUI binary was built. See `../results.json` → `gpui.probes` for commands, exit codes and error lines.
- The GPUI column stays missing. Simulated or borrowed numbers are never written as GPUI measurements.

## Workload (same as the web view)

1. Window/viewport 1440x900, one desktop window.
2. 18 cached fictional thumbnails, 160x100 each, generated locally (no network). Loaded and cached once before measurement.
3. Activity burst: 60 fictional events appended at one event every 33 ms (~2 s), with a visible counter and list update.
4. 30 scripted clicks: 24 thumbnail selections and 6 filter toggles between All, Changes and Checks. All 18 tiles stay visible; non-matching tiles dim to 32% opacity.
5. Data is fictional and deterministic; regenerate the exact data with `generateWorkload()` in `../lib.mjs`.

## Metrics and methods (match the web view definitions)

| Metric | Definition |
| --- | --- |
| Hardware | CPU model, logical processors, total RAM, OS, toolchain versions |
| Cold start | Process launch to first contentful paint, plus launch to workload ready (18 thumbnails loaded) |
| p95 click-to-paint | Click event start to the second frame after the DOM update, over the 30 scripted clicks; report p50, p95, max, mean, n |
| Idle CPU | CPU seconds used by the app process group over a 3 s quiet window after settle, as percent of one logical CPU |
| RAM | Process working set and UI/runtime heap after idle, state the exact method |
| Dropped frames | Frame interval sampling during the 60-event burst; a frame is dropped when its interval exceeds 1.5x the median interval of the same window; report dropped frames, percent, median/p95/max interval and mean fps |

## Acceptance for a later GPUI measurement

- `node experiments/ui/run.mjs` (or a sibling script) records real GPUI values in `results.json` under `gpui`, with command, exit code and method for each metric.
- Missing values stay `null`; no simulated value counts as measured.
- The comparison and recommendation are updated in `evidence.md` on the combined data.
