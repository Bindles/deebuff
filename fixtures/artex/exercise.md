# Artex recovery exercise

This is a fictional exercise. All names, repositories, paths and history in
`artex.json` are invented. Do not look up any account.

## Aim

Find the unfinished Artex change, its location and the next action, without
asking anyone or opening an account.

## Steps

1. Open `artex.json`. Read `project`, `checkouts`, `contributions`, `questions`
   and `recovery`.
2. Name the unfinished contribution. Check its state and its linked question.
3. Name where the change lives: checkout, branch and the file with the unpushed
   edit.
4. Name the next action. It starts from the old unanswered question.
5. Compare your answers with the answer key below. Then check that
   `node validate.mjs` passes.

## Answer key

| Item | Answer |
| --- | --- |
| Unfinished change | `c-fern-coast`, "Add coast palette entries" on `fork-fern` |
| Location | checkout `co-fern`, branch `coast-palette`, file `src/palette/coast.json` |
| Unpushed edit | `c-fern-local-edit`, local only, never pushed |
| Old unanswered question | `q-coast-base`, asked by Fern, no answers |
| Next action | `act-ask-owner`: get an answer to `q-coast-base`, then commit and push the local edit on `fork-fern/coast-palette` |

## Timed UI test

Status: **pending**.

The card asks for a 15-second limit. That limit needs a person and the later
UI. No one has timed it yet. Do not record a pass until a person runs the UI
with this fixture and reports the time.
