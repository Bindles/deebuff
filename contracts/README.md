# Activity record contract (DB-05)

This folder defines the smallest shared shape for Deebuff activity records and
a deterministic replay function. No provider identity, account or network value
is required or read.

`replay(events)` in `replay.mjs` takes an array of activity events and returns
`{latest, conflicts}`. Run `node contracts/test.mjs` from the checkout to check
the contract.

## Event envelope

Every record is one event about one entity. Allowed fields, and no others:

| Field | Type | Meaning |
| --- | --- | --- |
| `projectId` | non-empty string | Stable project scope. The same `eventId` or `entityId` in two projects is independent. |
| `eventId` | non-empty string | Stable ID of this observation inside its project. Duplicate deliveries repeat the same pair `(projectId, eventId)`. |
| `entityId` | non-empty string | Stable ID of the entity the event describes, unique inside `(projectId, kind)`. |
| `kind` | enum | `project`, `checkout`, `contribution`, `task`, `run`, `evidence` or `device`. |
| `observedAt` | integer or `null` | Source clock in milliseconds since the Unix epoch. `null` means the clock or time is unknown. |
| `source` | non-empty string or `null` | Where the observation came from, for example a device ID. `null` means unknown. Never a provider account. |
| `freshness` | enum | `fresh`, `stale` or `unknown`. It describes the observation; replay does not guess it from time. |
| `value` | any JSON value, key required | The entity payload or observation. Payloads may be `null` or contain unknown fields as `null`; see the Artex example below. |
| `parentRunId` | optional non-empty string | Only on `kind: "run"`. Names the parent run ID. Omit or use `null` for a root run; it must not equal `entityId`. |

IDs are compared as exact strings and must not be trimmed for comparison.
Records with missing, mistyped or extra fields are rejected with `TypeError`.
Objects must be plain acyclic JSON; array order is kept and object key order
does not matter.

## Entity kinds and stable identity

- `project`: one project scope, carrying its own metadata.
- `checkout`: one local checkout of a project on a device.
- `contribution`: one commit, proposed change or unpushed local edit from a fork or upstream.
- `task`: one unit of requested work and its question/state.
- `run`: execution of a task, optionally nested with `parentRunId`.
- `evidence`: a test, measurement or check attached to a run or task.
- `device`: presence or state of a machine, including disconnection.

An entity is identified by `(projectId, kind, entityId)`. Changing a path,
branch or labels does not change the identity; use a new `entityId` only for a
genuinely different entity.

## Replay rules

1. Canonicalize every event (sorted keys, `-0` as `0`, cloned values). Input is
   never mutated or shared with the output.
2. Group by `(projectId, eventId)`. Identical repeats are duplicates and count
   once. The same pair with a different payload is a conflict, not a newer
   value.
3. Drop conflicted events from `latest` and list them in `conflicts`. A conflict
   can appear after a previously accepted event; both stay visible until
   resolved.
4. For the remaining events of one entity, the winner is the highest
   `observedAt`. Unknown time (`null`) sorts below every known time. Equal
   times are ordered by the greater `eventId`, so the result does not depend on
   arrival order.
5. Return `latest` sorted by `(projectId, kind, entityId)` and `conflicts`
   sorted by `(projectId, eventId)`, each with sorted variants. Replaying the
   same events in any order gives the same JSON output.

A disconnected device stays in `latest` with its stale observation and its old
timestamp; replay never drops it or invents a fresh time.

## Artex fixture coverage

`contracts/test.mjs` replays events built from the fictional
`fixtures/artex/artex.json` fixture:

- duplicates and reversed order: replaying twice gives the same view;
- conflicting payloads for one event ID are reported and excluded from `latest`;
- two forks (`fork-fern`, `fork-rove`) with four contributions and three checkouts;
- a disconnected device (`travel-laptop`) with `stale` freshness;
- root run `r1` and child run `r2` with `parentRunId: "r1"`;
- evidence with an unknown result (`null`) and an unfinished task with an
  unanswered question;
- unknown time, ties, delimiter-like IDs, invalid records and a 10,000-event
  two-project replay (1,994 distinct entities) with no provider identity.

## Out of scope

This card defines the record and its replay only. Persistence, device
transport, UI and freshness calculation belong to later cards.
