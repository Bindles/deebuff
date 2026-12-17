# Deebuff product and delivery spec

## First outcome

From the gaming PC, recover a project, see what changed, recognize which machine needs attention and send the next bounded request. The operator should be able to return after a weekend without reconstructing a directory, account or chat. Preserve unfinished work even when a device disappears.

## Available in this build

- Start Deebuff.cmd opens Control room on loopback port 47830. Delivery board uses 47831. The coordinator can run with the browser closed. Keep the host running and awake.
- Native Windows Deck launchers (Deebuff Desktop.cmd, Deebuff CLI.cmd) tile paired Desktop windows or isolated CLI profiles A-D. The CLI Deck reads one selected local project folder, shows it in the window title and launches sessions there. The optional app/picker/Projects.cmd chooser lists and creates immediate non-link folders under C:\project\freebuff\local and passes the choice to the CLI child only. It starts no session or sign-in.
- Start Studio.cmd opens Studio on loopback port 47829 for one paired Alienware workspace. A restricted SSH command manages Git project folders with queued, review and done tasks under ~/Deebuff. Account labels organize tasks only. The Studio handoff strip relays the current paired assignment and newest report. No shell commands, sign-in or automatic agent start.
- My projects scans Git metadata under C:\project and the parent ChatGPT folder on this PC, two levels deep, up to 80 checkouts. Exclude Buffer-prefixed folders, worker folders, hidden folders and links. Remember the last observation for missing checkouts. Group likely related histories, keep every checkout separate and retain unknown push state. A common history is a hint, never permission to merge, deduplicate files or delete.
- The first watch lasts six hours. Check about every 15 minutes in a separate process. Stop watch prevents future scans. Refresh requests one scan. A snapshot records branch, head, local counts and upstream distance. A change in a count or tip can be observed. Same-count edits between scans may be invisible. Notes are local to the current browser, separate from Git and from remote briefs.
- Draft for either paired Desktop opens a project-labelled composer. Only the submitted project and instructions travel. Neither repository access nor a working folder follows from the label.
- Each PC has one current assignment and up to twenty pending. A manual Desktop request fetches one. UPDATE records progress. BLOCKED keeps ownership and needs a decision. DONE records claimed completion and exposes the next item. Skip invalidates the old address. Late results cannot advance the next task. Keep evidence separate from approval.
- A single six-hour private receiver serves two paired addresses with separate credentials and pinned certificates. Stop either window to stop both. Enrollment and the legacy connectivity probe retain short windows. Manual Desktop initiation remains necessary. Closing the browser does not end the receiver. Logs and pairing material stay on the coordinator. No remote shell, unattended model calls, automatic account changes or new paid service.
- The public site at https://dee-zj4175.freebuff.site is a static single-page showcase with an interactive weekend board built from the fictional `fixtures/weekend/weekend.json` fixture. It loads only local assets, needs no sign-in, makes no external requests and has no backend. The site lives in `site/`; see `site/README.md`.

## Automatic local reviews and change feed

Select Delegate, choose a project and enter a review prompt. Automatic uses Ollama on localhost port 11434 and the installed qwen35-fast:latest model. The worker holds one local inference at a time and checks for Fortnite before starting. A running job can be cancelled. Pause prevents new starts. No shell actions, paid API calls, self-approval or repository edits come from the model. Review the advice independently. If Ollama is offline the task is blocked.

The prompt includes cached Git metadata and a bounded subset of source filenames since the previous completed review. An optional local diff includes up to 4,000 characters of tracked source changes against HEAD. A live watch groups saves over 450 ms. It ignores hidden, dependency and build folders and covers selected source extensions. Git counts refresh separately. The last 160 batches and up to 100 review records including prompts and responses are saved in the coordinator Git metadata directory. A changed filename does not imply a successful build or identify the author.

A review can schedule one follow-up if a change is observed during inference. New edits after completion mark the earlier advice as potentially stale. The feed cannot change an in-flight model context or send unsolicited updates to Freebuff. Watch expiration ends file monitoring. The local queue remains available. Jobs interrupted during inference need review before resubmission.

## Independent writer sessions

Build a feature accepts a small pure JavaScript function and an example. A queue held under the coordinator Git metadata directory waits for a connected free writer. Each writer owns one card at a time. Parked observation cards preserve their checkouts and scope without occupying compute slots.

The paired Desktop shortcut can bootstrap a separate six-hour Bash process when a writer assignment is armed. Both ends must remain awake. The worker uses the existing pinned connection and a fresh temporary Git repository per job. It checks its own assignment about every eight seconds. No Freebuff input is automated. Stopping the process, losing the host repeatedly or reaching the time limit requires a new launch.

After a check-in, local Qwen on the coordinator generates the function from the card and example. The worker writes that exact source, checks the export and Git whitespace, checks syntax where Node exists and commits it. The host independently checks syntax, matches the source and creates a scoped review commit against the pinned base. The reported remote hash is provenance supplied by the worker. The remote Git history itself is not imported. Results are untrusted until inspected and tested. No automatic execution or merging of model output.

Cross-PC integration was exercised with DB-23, DB-24, DB-25 and DB-27. DB-26 was rejected and superseded. Independent review corrected two issues. The four modules now power the Control Room history and status views. The interface currently creates new utility modules only. General repository editing, provider-side model routing, full builds and unattended acceptance remain outside this pilot.

## Delegation contract

1. Give each task a project, objective, allowed inputs and writes, evidence, budget and stop condition. Prefer local deterministic checks, then a bounded Desktop assessment. Use GPT for unresolved decisions, UI direction and acceptance review.
2. Reserve an exclusive checkout and scope for any writing through dispatch.mjs. Two local writer slots. A Desktop diagnostic does not reserve one or grant permission to write. Blocked writers retain their slot and checkout. No recursive assignment or concurrent edits to a shared path.
3. Require one scoped commit, test output and a short handoff. Independently inspect the pinned diff, reproduce acceptance and choose accept or revise. Never execute returned text. Keep both alternatives until review. A failed integration stops.
4. The next priority is broadening autonomous work beyond small modules. Test a supported supervised session with multiple bounded checks and one report. For unattended work, restrict execution to explicitly approved local test recipes with fixed arguments, workspaces, deadlines and cancel controls. Maintain a separate approval for writes and publication.

## Release gates

| Gate | Demonstration | State |
| --- | --- | --- |
| Recover | Find one project among 18, its outstanding work and a next step within 15 seconds | Local view built, human timing pending |
| Deliver | Both paired PCs fetch different tasks during one window, send receipts, and fail to read each other's work | Both real devices reported DONE in one shared window. Cross-device denial verified on loopback. |
| Build | One supervised remote writer hands back a reviewed isolated change without moving personal files | Verified for bounded modules with independent review |
| Continue | Interrupt a six-hour run, reconnect, recover remaining work without duplicate writes or quota surprises | Local watch available, distributed run pending |
| Everywhere | Enrolled phone can inspect, pause and answer one blocked task from outside Wi-Fi | Pending authenticated remote access |

## Next product increments

- Resolve DB-02 and DB-03 from real observations. Keep untested Remote, CLI resume and Mission capabilities unknown. Make the integration decision from recorded evidence.
- Consolidate per-device inventories and task receipts into a project timeline. Add durable synchronized next steps, provenance and an attention list ranked by blockers, review requests and time since progress. Keep a compact fleet strip and expand details on demand.
- Prefer Alienware for compatible Linux builds and shared caches. Preserve Windows-only workloads on Windows. Measure disk and memory before recommending relocation. Give games and personal use priority. Never remove tools or copies automatically.
- Add private phone access, one-tap pause and bounded approvals before remote writes. Test disconnects, expired permissions, stale requests and duplicate receipts.
- Add live previews, reversible alternatives, annotations and Codefield-style playback of observable edits, tests and results. Correlate parent tasks and subagents. Display missing telemetry explicitly. Never synthesize private agent reasoning.

## Activity and chat visibility

Start with the simplest surface that answers the question. The Control Room groups events by task and shows the latest decision, machine, recorded evidence and local card link. Mark seen only changes this browser's time marker for the current filter scope. It never approves code or clears a blocker. Newness uses the recorded event time. The screen refreshes every few seconds while open, without model requests. Desktop reports and local reviews use their separate retained histories.

Use /deebuff-status in Freebuff Desktop when the coordinator checkout is open and its project skill is recognized. The skill asks for a single local summary on demand. The built-in terminal or a terminal alongside CLI can run node app/status.mjs --follow from the same checkout. This follows the Deebuff coordinator alone. Neither path edits conversation storage or launches a Freebuff session. A different local project such as comm requires its own authorized integration and project mapping.

Future option for native action receipts. Verify a documented client extension or an applicable open-source client license and extension point first. Prefer passive annotations attached to a project and task ID, with deduplication, explicit user opt-in and no inference call. Do not inject prompts, edit history files or depend on undocumented private APIs. Implement only if the activity view and on-demand status leave a concrete gap.
