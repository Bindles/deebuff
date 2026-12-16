# DB-06 · UI performance pilot (experiments/ui)

Compares a lightweight web view with a GPUI desktop slice using the same fictional workload: 18 cached thumbnails and a 60-event activity burst. Time-boxed to one session. Results are in `evidence.md` and `results.json`.

## Rerun

From the checkout root (Node 26 and Microsoft Edge on Windows; no packages, no network):

```
node experiments/ui/run.mjs     # benchmark; rewrites results.json and evidence.md
node experiments/ui/test.mjs    # deterministic helper and fixture checks
```

`run.mjs` launches headless Edge with a temporary profile under the OS temp folder, drives it over the DevTools Protocol on loopback, and deletes the profile when done. It needs about 15 seconds. It does not touch a normal Edge profile.

## Files

- `lib.mjs` — deterministic fictional workload, percentile/frame statistics, evidence renderer.
- `view.html` — vanilla HTML/CSS/JS view: 18 thumbnail tiles, three filter buttons, detail panel, activity feed. No dependencies, no external requests.
- `run.mjs` — static loopback server, Edge CDP client, measurements, GPUI toolchain probe, writes `results.json` and `evidence.md`.
- `test.mjs` — `node:test` checks for workload generation, view constraints, statistics, cold-start math and evidence rendering.
- `gpui-spec/README.md` — identical workload spec and metric definitions for a future GPUI desktop slice (not built or run here).
- `results.json`, `evidence.md` — measured output from the latest run.

## Method summary

- **Web view**: vanilla page served from 127.0.0.1, 18 SVG thumbnails generated locally with immutable cache headers, loaded and decoded before measurement.
- **Cold start**: Edge process spawn (epoch clock) to the page's `first-contentful-paint` entry. App-ready time (18 thumbnails decoded plus one frame) is reported separately.
- **p95 click-to-paint**: 30 trusted CDP mouse clicks (24 tiles, 6 filters). Latency is click-event start to the second `requestAnimationFrame` callback after the DOM update (nearest-rank p95).
- **Idle CPU**: 3 s quiet window after settle; `SystemInfo.getProcessInfo` cpuTime delta summed across all headless Edge processes, shown as percent of one logical CPU.
- **RAM**: page `JSHeapUsedSize` from CDP `Performance.getMetrics`; Edge working set summed from `Win32_Process.WorkingSetSize` for processes tagged with the temporary profile name.
- **Dropped frames**: `requestAnimationFrame` interval sampling during the 60-event burst (33 ms event interval). Expected frame time is the median interval in the window; a frame is dropped when its interval exceeds 1.5x that median. Reports dropped count/percent, median/p95/max interval and mean fps.
- **GPUI slice**: read-only probe of `rustc`/`cargo`, local cargo cache names and offline `cargo metadata` with `CARGO_NET_OFFLINE=true`. No crates are fetched or built and no GPUI numbers are reported.

## Limits

- One synthetic headless run on one Windows PC; not a device test, phone test, gaming-impact test or human timing test (the 15-second Artex recovery test still needs a person).
- One pass only; cold start, idle CPU, working set and frame intervals vary between runs (two runs in this session: cold start about 800 and 930 ms, idle CPU 0.3% and 1.5%, working set 797 and 861 MiB).
- Headless Edge uses its own rendering path; a visible window or different hardware can give different numbers.
- Cold start includes Edge startup on a warm filesystem.
- The web view is a minimal benchmark page, not the Mission Control prototype.
- GPUI is unmeasured because offline dependency resolution failed; every GPUI cell is missing, not zero. See `gpui-spec/README.md`.
