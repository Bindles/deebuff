# Weekend recovery exercise

This is a fictional exercise. All names, paths, machines and history in
`weekend.json` are invented. Do not look up any account.

## Aim

Answer these questions from `weekend.json` and the replayed activity alone,
without opening a terminal on another PC.

## Steps

1. Read `weekend.json`. Note the fixed snapshot time in `meta.generatedAt`.
2. Replay `events` through `contracts/replay.mjs` with `node fixtures/weekend/validate.mjs`.
3. Work out each project's lane with the precedence blocked, review, running,
   queued, stale, recent.
4. Find the project that needs a decision, the unfinished change and where it lives.
5. List the unpushed local edits, the disconnected device and the stale project.
6. Find the unassigned idea, the failed or unknown evidence, and the duplicate event.
7. Compare your answers with the key below.

## Answer key

| Question | Answer |
| --- | --- |
| Which project needs a decision? | Fieldnotes (`p-fieldnotes`), lane Needs input. Pending decision `d-field-cache` belongs to task `t-field-cache` ("Decide how the offline map cache ships"). |
| What are the decision choices? | Keep, Request changes and Reject, each with a written consequence. Keep ships the cache beside the base tiles; Request changes asks `fork-fern` to make it opt-in per map; Reject closes the change and keeps the checkout intact. |
| What is the unfinished change and where is it? | `c-field-cache` ("Add an offline tile cache"), state unfinished, on checkout `co-field-fern` on Main PC, branch `offline-cache`, fork `fork-fern`. The upstream checkout `co-field-main` on Main PC is on branch `main`, has no fork and is clean. The related checkout `co-field-rove` on Alienware uses fork `fork-rove` on branch `tile-cache`; it stays separate. |
| How old is the open question? | Task `t-field-cache` was created at `2026-01-08T20:00:00.000Z`. At the snapshot time (`2026-01-11T18:00:00.000Z`) it is 70 hours old and still blocked with no answer. |
| Which local edits are unpushed? | `c-field-local-legend` on `co-field-fern` (`fork-fern`, branch `offline-cache`, 1 unpushed commit), and the stale `c-garden-seed` on `co-garden-legion` on Legion. |
| Which device is disconnected? | Legion (`legion`): `connected: false`, freshness `stale`, last seen `2026-01-10T09:14:00.000Z`, free space unknown (`freeBytes: null`). Its checkout `co-garden-legion` keeps that old timestamp. |
| Which project is stale or forgotten? | Garden Log (`p-gardenlog`), lane Stalled. Tidepool (`p-tidepool`) also has the stale flag, but queued takes precedence, so its lane is Queued. |
| Which idea is unassigned? | `idea-fog-bell` ("Try a foghorn reminder at high tide for the tide chart"), project `null`, state captured. The assigned example is `idea-plant-notes` for Sunroom (`p-sunroom`). |
| Which evidence is unknown or failed? | `e-field-cache-unknown` has result `null` and observation time `null`. `e-sunroom-calibrate` has result `unknown`. `e-tidepool-export` failed. `e-field-legend` and `e-ledger-import` passed. |
| Which event is duplicated, and what happens on replay? | `ev-field-cache` is delivered twice with the same payload. Replay counts it once and returns the same latest view in any order. The earlier online event for Legion is superseded by the stale offline event but stays in the log. |
| Which runs are nested? | Root run `r-field-legend` and child run `r-field-legend-2` with `parentRunId: "r-field-legend"`, both for task `t-field-legend`. |
| What about the resolved decision? | `d-ledger-dedupe` on `t-ledger-import` in Ledgerlight (`p-ledgerlight`) was resolved with Keep. |

## Lanes

| Project | Flags set | Lane |
| --- | --- | --- |
| Fieldnotes (`p-fieldnotes`) | blocked, review | Needs input |
| Ledgerlight (`p-ledgerlight`) | review, running | Review |
| Sunroom (`p-sunroom`) | running, queued | Active |
| Tidepool (`p-tidepool`) | queued, stale | Queued |
| Garden Log (`p-gardenlog`) | stale | Stalled |
| Postcards (`p-postcards`) | none | Recent |

All six lanes appear: Needs input, Review, Active, Queued, Stalled, Recent.

## Check

Run `node fixtures/weekend/validate.mjs` from the repository root. The validator
replays `events`, checks duplicate handling and confirms that this answer key
still matches `weekend.json`.
