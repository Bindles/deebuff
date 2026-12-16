# DB-06 · UI performance evidence

Fictional synthetic workload. Measured on one Windows PC in one headless-browser session. This is not a device test or a human timing test.

## Hardware and software

| Item | Value |
| --- | --- |
| CPU | 12th Gen Intel(R) Core(TM) i7-12700KF (20 logical processors) |
| Total RAM | 31.82 GiB |
| OS | win32 10.0.26300 x64 · Windows 11 Home |
| Node | v26.13.0 |
| Edge | Edg/159.0.4402.55 |
| Viewport | 1440x900 |

## Results

| Metric | Lightweight web view | GPUI desktop slice | Method |
| --- | --- | --- | --- |
| Cold start (launch → first contentful paint) | 799.3 ms (app ready at 533.2 ms) | missing | Epoch clock from Edge process spawn to paint entry `first-contentful-paint`; app ready is 18 decoded thumbnails plus one frame |
| p95 click-to-paint (30 scripted clicks) | 13.80 ms (p50 8.40 ms, max 13.80 ms) | missing | Trusted CDP mouse clicks on tiles and filters; click event start to the second requestAnimationFrame callback after the DOM update |
| Idle CPU (3.0 s window) | 0.34% of one core (0.010 s CPU across 15 processes) | missing | CDP SystemInfo.getProcessInfo cpuTime delta for the headless Edge process group after settle |
| RAM | 1.0 MiB page JS heap; 797.3 MiB Edge working set | missing | CDP Performance.getMetrics JSHeapUsedSize after idle; OS working-set sum for Edge processes tagged with the temporary profile |
| Dropped frames (60-event burst, 2369 ms) | 1 of 340 frames (0.3%; median frame 6.90 ms, p95 7.00 ms, mean 143.6 fps) | missing | requestAnimationFrame interval sampling during the burst; a frame is dropped when its interval exceeds 1.5× the median frame interval. Events delivered: 60/60 |

## Missing measurements

- GPUI desktop slice: **unavailable**. Offline dependency resolution for a new gpui 0.3.0 crate failed with network disabled (error: failed to download `fontconfig-parser v0.5.9`). Cargo stopped before compiling anything, so no GPUI binary was built or run and full compile was not attempted in the one-session time box.
- Probe `rustc --version` → ok, rustc 1.100.1 (20ddd0171 2026-11-25)
- Probe `cargo --version` → ok, cargo 1.100.1 (3acc79c0c 2026-11-05)
- Probe `cargo metadata --offline --format-version 1` → failed, exit 101: error: failed to download `fontconfig-parser v0.5.9`
- Local cargo cache (names only): gpui crates: gpui-0.2.2, gpui-0.3.0, gpui-macros-0.2.2, gpui-macros-0.3.0.
- No GPUI numbers are reported because no GPUI binary was built or run. Every GPUI cell is missing, not zero.

## Recommendation

**lightweight web view.** It is the only option with measured values. The GPUI slice was not built or run, so every GPUI metric is missing; under the card rule to choose the simpler option when unmeasured, the lightweight web view wins provisionally. Revisit GPUI only when a runnable slice and its toolchain are available.

## Limits

- Synthetic headless run on this PC only; one session, one pass. Not a phone, gaming or real-project measurement.
- One pass only: cold start, idle CPU, working set and frame timing vary between runs (a first run in this session gave about 930 ms cold start and 1.5% idle CPU).
- Cold start includes Edge process startup on a warm filesystem; headless rendering may differ from a visible window. FCP is the browser paint-timing entry, reported separately from app-ready time.
- Web view means this vanilla HTML/CSS/JS page in Edge, not the product prototype. GPUI was not compiled or run.
- Rerun with `node experiments/ui/run.mjs`; raw values are in `experiments/ui/results.json`.

