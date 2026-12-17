# Weekend fixture

A deterministic, **fictional** sample dataset for Deebuff cards 08–10 and 13–14.
All machines, people, projects, paths, commit IDs and history are invented.
Nothing here connects to a network, an account or a real repository.

The snapshot time is fixed at `2026-01-11T18:00:00.000Z`, a Sunday evening.
Use it to try the wall, focus view, attention list and daily review without
touching real checkouts.

## Files

| File | Purpose |
| --- | --- |
| `weekend.json` | The dataset: meta, devices, projects, checkouts, contributions, tasks, decisions, evidence, ideas and replayable activity events. |
| `validate.mjs` | Checks the shape, links, lane precedence, DB-05 replay rules, duplicate handling and that these docs match the data. |
| `exercise.md` | Practice questions and the complete answer key. |

Run from the repository root:

```
node fixtures/weekend/validate.mjs
```

The validator imports `contracts/replay.mjs` from DB-05. It exits 0 when every
check passes and prints one PASS line per check. `node contracts/test.mjs` is
unaffected.

The public site serves a copy of this file at `site/public/data/weekend.json`. After
changing the fixture, refresh that copy with
`cp fixtures/weekend/weekend.json site/public/data/weekend.json` and rerun the validator.

## What it contains

**Devices.** `main` (Main PC, Windows 11, fresh, 200 GiB free), `alienware`
(Alienware, Omarchy Linux, fresh, 128 GiB free) and `legion` (Legion,
Windows 11, disconnected, stale, free space unknown, last seen
`2026-01-10T09:14:00.000Z`).

**Projects and lanes.** Lane precedence matches
`app/modules/alienware-32/index.mjs`: blocked, then review, then running, then
queued, then stale, else recent.

| Project | Id | Flags set | Lane | Next step |
| --- | --- | --- | --- | --- |
| Fieldnotes | `p-fieldnotes` | blocked, review | Needs input | Answer the tile cache question, then keep or request changes on `c-field-cache`. |
| Ledgerlight | `p-ledgerlight` | review, running | Review | Review `c-ledger-import` and `c-ledger-split`. |
| Sunroom | `p-sunroom` | running, queued | Active | Finish sensor calibration; the schedule editor is queued behind it. |
| Tidepool | `p-tidepool` | queued, stale | Queued | Start the queued SVG export when a writer slot frees. |
| Garden Log | `p-gardenlog` | stale | Stalled | Reconnect Legion to refresh the stale seed-import checkout. |
| Postcards | `p-postcards` | none | Recent | No next step yet. |

All six lanes appear: Needs input, Review, Active, Queued, Stalled and Recent.
Each precedence rule is exercised by a project with more than one flag set.

**Related checkouts and forks.** Fieldnotes has three checkouts across two
PCs:

- `co-field-main`: Main PC, upstream `main`, no fork, clean.
- `co-field-fern`: Main PC, fork `fork-fern`, branch `offline-cache`, 2 tracked
  changes, 1 untracked file, 1 unpushed commit.
- `co-field-rove`: Alienware, fork `fork-rove`, branch `tile-cache`, clean.

The other projects each have one checkout: Ledgerlight (`co-ledger-main`),
Sunroom (`co-sunroom-alien`), Tidepool (`co-tidepool-main`, push state unknown),
Garden Log (`co-garden-legion` on the disconnected Legion, stale) and Postcards
(`co-postcards-alien`, no commits yet).

**Unfinished work and decisions.**

- `c-field-cache` ("Add an offline tile cache", `fork-fern`, `co-field-fern`)
  is the single unfinished contribution. It needs the pending decision
  `d-field-cache` on task `t-field-cache`.
- `d-field-cache` offers Keep, Request changes and Reject, each with a
  consequence. `d-ledger-dedupe` is already resolved with Keep.
- `c-field-local-legend` is an unpushed local edit on `co-field-fern`; a second
  stale unpushed edit, `c-garden-seed`, waits on `co-garden-legion`.
- Tasks cover blocked, unfinished, in-progress, review and queued work.
- Evidence includes pass, fail, unknown and `null` results, plus a `null`
  observation time for `e-field-cache-unknown`.
- `idea-fog-bell` is an unassigned captured idea; `idea-plant-notes` is assigned
  to Sunroom.

**Activity events.** `events` follows the DB-05 envelope from `contracts/`.
It contains 31 distinct events plus one duplicate delivery of `ev-field-cache`,
two forks, the parent/child run pair `r-field-legend` → `r-field-legend-2`,
Legion's online-to-offline transition with stale freshness, an event with
unknown time (`observedAt: null`), and evidence with null and unknown results.
Replaying in any order gives the same view; duplicates count once; there are
no conflicting payloads.

## Using it in later cards

- Cards 08–09: load `weekend.json`, replay `events` with
  `contracts/replay.mjs`, and check that checkouts, forks, duplicates, stale
  timestamps and unfinished items survive persistence and reload.
- Card 10: render the six projects, the three-device strip, ideas and one
  decision at a time (`d-field-cache`) from this data.
- Cards 13–14: rank the pending decision, near-finished review work and the
  stale Garden Log; build a daily review from evidence and ideas.

Treat every value as fictional sample data, not as a measurement of real PCs.
