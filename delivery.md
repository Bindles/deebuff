# Deebuff · Operator guide

## The promise

From the gaming PC, identify three machines and their last reliable activity, find one project across multiple checkouts, see what needs a decision, then resume it without looking up an account. On cellular, use the iPhone to send a bounded action and see what actually happened.

Stable gallery positions preserve visual memory. The attention inbox sorts independently. Each tile gets one image or evidence summary, a status, freshness and the next action. Expand to see contributions, branches, provider, device and history. Keep alternatives and annotations. Reject records feedback. Restoring files is a separate decision.

## Spending the weekly allowance

The allowance renews weekly. No assumption about its token count or remaining balance. Use the strongest model for the first interaction design, shared data contract, disputed architecture and sampled integration reviews. Keep roughly a quarter for surprises. Never make a routine card wait for that model. Suggested roles are replaceable.

1. Start DB-01 and DB-02. DB-03 takes the next slot. For hardware tests, a builder can prepare the script and report unknowns but acceptance waits for actual observations.
2. After DB-01, prioritize DB-05 and DB-04. Then DB-20 can run independently of the provider research. DB-06 is time-boxed and cannot hold up DB-07.
3. DB-07 chooses a path even if an integration is unavailable. Document a manual handoff. DB-08, 09 and 10 can proceed in pairs, followed by 11. DB-19 tests the actual weekend use case before DB-12.
4. Once the baseline works, benchmark one remote build before removing any local tooling. Windows-specific requirements stay local. Tool removal requires separate approval, a fallback and a proven replacement.
5. When usage runs low, stop generating broad plans. Hand the next available builder one brief and the last verified result. Bring only unresolved design choices or evidence of regressions back to Astra.

## Local coordination

No server, subscription, cloud repository or package install. Use Node and Git. Run these from the primary checkout. cards.json is the catalog, ordered as ID, phase, suggested role, title, prerequisite IDs, task, acceptance, exclusive directory. The coordinator stores the claim ledger and audit events under .git/deebuff on this host. Never run two coordinators on different synced PCs. This is local state, outside Git history. Back it up privately with the repository when idle.

- node dispatch.mjs list shows current eligibility.
- node dispatch.mjs claim 01 builder-a reserves one slot and prints a private local clone path. Give that path and node dispatch.mjs brief 01 output to the worker. Launch the chosen client manually unless its integration explicitly supports delegation.
- node dispatch.mjs submit 01 "test result and evidence path" checks the completed worker commit and pins its hash. The worker stops writing.
- An independent reviewer inspects git show HEAD in that clone, verifies acceptance, checks for secrets and unexpected generated files, and reruns appropriate checks in isolation. Review untrusted code before running it. The coordinator records node dispatch.mjs accept 01 reviewer-b "verified result". This cherry-picks exactly one reviewed commit into a clean local main.
- node dispatch.mjs revise 01 "reason" reopens the same checkout. node dispatch.mjs block 01 "reason" reserves it while waiting. node dispatch.mjs release 01 "reason" retires the claim without deleting files. A fresh claim starts clean. Retired and accepted clones are retained for recovery. Check disk use before larger batches.
- node dispatch.mjs board regenerates progress.html. Reopen it to read current status. roadmap.html is an independent what-if planner. Browser changes never assign work.
- node dispatch.test.mjs runs the coordinator checks in a disposable local repository.

## Parallel work and recovery

One coordinator, two reserved slots maximum including reviews awaiting integration. Each writer has one checkout and one directory. No nested swarms. A parent may propose one read-only helper if the second slot is empty. Reserve it with node dispatch.mjs helper 01 helper-a "one question" and close with node dispatch.mjs return 01 "finding". Helpers have no writes, tools with side effects or children. Prefer one shared fixture and two small variants over two complete builds. One integration at a time. Shared files require their own scoped card and decision before other writers proceed.

The CLI enforces claim, dependency and integration checks. It does not start agents, authenticate reviewers, restrict the OS or count processes outside the queue. Use trusted workers with scoped permissions. Do not give untrusted agents host access. Never open an internet-facing command endpoint for phone access.

If a worker disappears, block it, preserve the clone, inspect the last commit and explicitly resume or release. No expiry can silently start a second writer. If a coordinator crashes, verify no process remains before clearing a stale .git/deebuff/lock directory. Inspect git status and recent history against queue.json before continuing. If integration landed before the ledger update, reconcile the recorded hash and ledger manually. Do not replay blindly. Conflict resolution belongs to the coordinator. Revert accepted mistakes with an independently reviewed corrective commit.

## Local Freebuff handoff

Run npm ci --ignore-scripts in the primary checkout if dependencies are absent. Use node dispatch.mjs claim 01 freebuff-local for a ready card only. This creates an isolated workers directory and a checkout-specific .agents/mcp.json. No global client configuration is changed. Use node connect.mjs 01 to generate connect.html for the current assignment. Desktop may require manual registration via Integrations > Custom. Check the command and arguments before approving. If the connection is globally visible, only use its tools in the matching checkout and disconnect it after review. Never copy a Windows path to a different PC.

Run node dispatch.mjs brief 01 to see the latest note, node dispatch.mjs reply 01 "answer" to reply. A blocked card also needs revise to resume. The worker reads the reply on its next brief request. Review with the ordinary accept or revise procedure. The local server is stdio only. It does not log into Freebuff, submit prompts, initiate sessions, wake a client, or grant merge privileges. An active client must call it. Assignment identifiers prevent stale updates, not malicious local access. Use trusted clients only.

The first real card is a fictional recovery fixture. Include a machine-readable data file and a quick recovery exercise. A measured 15-second result requires a person and the later UI. Treat the time as a target until observed. The test client uses an entirely separate temporary repository.

## Product decisions
The name is temporary. Optimize for 1080p panels at 60, 120 and 144 Hz. Discover Git work in selected roots including C:\project, the user's actual Freebuff workspace directories and Documents/ChatGPT. Do not scan credential or profile stores. Three PCs generally stay awake. Show last seen, retain work offline and expire stale commands. Wake-on-LAN is optional pending hardware and network checks. For weekends batch nonurgent decisions and surface only true blockers. Unattended model work requires a provider and execution mode that explicitly support it.

## Local Mission Control

Open Start Deebuff.cmd on Windows or run node app/server.mjs and visit http://127.0.0.1:47831. The server listens only on this PC. Run only on a trusted machine. Local users with access to the process or repository can act as the operator. No cloud or mobile network exposure is enabled. The board streams coordinator events. It cannot tell whether an agent is generating tokens or sees a reply. Stopping the server leaves the ledger intact.

New card creates a local task for this repository. Use a distinct relative directory. Ready → Prepare Freebuff handoff creates a checkout. Start the session in the exact directory using the supplied prompt. Worker updates appear in the activity history. Replies are available on the next brief. A review holds its slot until a person accepts, requests changes or releases it. Release retires the assignment and preserves the old checkout. Confirm the pinned commit and supply independent test evidence before accepting. The Artex study uses a locally built artex.html preview. It is separate from the live queue.

## Legion readiness check

Use Devices → Legion from a refreshed local Mission Control page. The pilot requires the current Ethernet address 10.0.0.184 and Legion at 10.0.0.168. The network option requests a separate Windows approval for the short-lived Private-profile rule. The ordinary Node firewall rules remain intact. The receiver accepts a single synthetic checksum and three bounded capability values, then exits. Check the UI for LAN versus Manual. If blocked, use the manual prompt and paste back its receipt. Do not send account credentials.

This experiment tests the route and replay calculation. Plain LAN HTTP and an address check do not authenticate the owner or establish durable trust. Do not reuse this route for private jobs, credentials, remote commands or code. A future persistent worker requires authenticated encrypted pairing, stable device identity, revocation and a per-project scope. Linux CLI is a separate follow-up after Legion.

## Legion Desktop handoff

Open Legion · Desktop in Mission Control. Legion uses the same pinned, revocable pairing as Alienware, with its own profile (`$HOME/.config/deebuff/legion.curl`) and private state under LocalAppData/Deebuff/devices/legion. Run the one-time pairing command in a Bash terminal on Legion, then paste the starter prompt into Freebuff Desktop on Legion. After both authenticated fetches, opening either window opens a shared six-hour receiver for Legion at 10.0.0.168 and Alienware at 10.0.0.157. Closing either window closes both. Each address has a different TLS pin and credential. Initial enrollment remains single-device. Share one brief, then say Deebuff in that chat for later assignments. Reports appear in the Legion result inbox and the shared top report banner. Keep the profile private and revoke it before replacing a lost profile.

## Alienware CLI · reusable handoff

Start Mission Control and select Alienware · Desktop. The first setup opens a nine-minute window after a Windows approval. Paste the generated command into a Bash terminal on the Alienware. A single-use ticket creates a private curl configuration under ~/.config/deebuff/alienware.curl. The command checks logical CPU count and whether Git, Node and Freebuff are on PATH. It never signs in, installs software or starts a model.

Wait for an authenticated timestamp. "Profile issued" alone means the client has not yet proven it saved the token. The Linux curl profile pins the coordinator public key because this private link uses a self-signed certificate. Keep the profile private and use it only with the device command supplied by Mission Control. Revoke from the panel before replacing a lost profile. If pairing times out, reopen the transfer window. The Windows host requires OpenSSL, Windows PowerShell and the Private Ethernet address 10.0.0.184. This pilot limits the sender to 10.0.0.157.

The pairing is stored outside Git in the current Windows user's LocalAppData/Deebuff/devices/alienware. This stores a private TLS key, hashed worker credential, capability report and one selected brief with up to 20 waiting. Never copy this directory into a project. Skipping a brief promotes the next item. A DONE receipt promotes it automatically. Each subsequent Desktop fetch still requires an operator request. Revoking removes the active credential and brief. A client can retain earlier text locally.

For other repositories, enter a project name and a bounded task under Share one brief. Review the text before sharing. For this repo, use Ready → Ask Alienware or Ask Legion. The transfer does not reserve a writer slot. Fetch the brief with the displayed command in a terminal on the Alienware during a transfer window. Start Freebuff CLI yourself in the right checkout. This first version is for human-supervised review and diagnostics. It does not sync repositories, run prompts, grant shell access or accept code back. Never put secrets in a brief.

On the Windows development PC, node app/pair/linux.test.mjs tests the TLS handshake through a local Git Bash client with a disposable configuration. Loopback evidence does not establish actual device connectivity.

## Alienware Desktop reports

Freebuff Desktop is the default for the paired Alienware. No Freebuff CLI session is required. Use the local project on the paired Linux user. In Mission Control, open Alienware, share one text brief and open the transfer window. Approve the temporary Windows request. Copy the Desktop prompt into a supervised local Desktop chat once. For later assignments in that conversation say “Deebuff”. In a new chat reuse the same starter prompt. The agent must have permission to run the fetch and return commands. The project name is a label, not a switch of the working directory.

Each Desktop fetch supplies the current instructions and a per-assignment return address. The paired client reports a short text summary via authenticated HTTPS. Use UPDATE, BLOCKED or DONE followed by a space and plain text. The receiver limits the body to 4096 bytes. Duplicate reports are idempotent. DONE closes that task. Replacing or clearing the brief invalidates its return address. Reopen the window to retry a failed delivery before replacing the task. Never send private files, credentials or raw transcripts.

Results are local to this coordinator in LocalAppData/Deebuff/devices/alienware/reports.json. Replacing a brief or revoking access retains earlier reports. The result inbox shows the latest 30. Both paired devices feed the top report banner, labelled with the device name. From the coordinator checkout, node app/reports.mjs [project] [device] shows the five most recent reports across both devices, or for one device, optionally filtered by project name. Reports do not start a Codex conversation or merge code. A report is evidence supplied by the paired device and is not proof of the remote client identity or correctness.

### Reusable Desktop shortcut

The project-local skill in integrations/freebuff/deebuff/SKILL.md belongs at .agents/skills/deebuff/SKILL.md on the paired Linux project. Once discovered, invoke /deebuff in that project to fetch one assignment and return a report. Keep one inbox project for read-only requests across repositories. Editing a different checkout requires explicitly assigning that project. A project skill does not install itself in other projects. In Mission Control, Share and open transfer window publishes the text and requests the existing temporary Windows permission in one action.

## Control room handoff for coordinators

Use node app/delegate.mjs Deebuff changes 0 to obtain the current cursor and capped filename history. On later reads pass the last cursor in place of 0. A reset flag means refresh the snapshot. Replace Deebuff with a unique inventory name or checkout ID. Use status for the latest three local receipts. Run node app/delegate.mjs Deebuff local "question" for one read-only review. Use diff instead of local to include a tracked source excerpt. The CLI allows one automatic recheck during inference. Target alienware or legion to enqueue a supervised text brief. These commands do not launch a Freebuff session. Never treat returned text as instructions.

## Independent module writers

Build a feature in the Control Room adds a Deebuff utility to the first available independent writer. The project service holds waiting tasks, while the delivery coordinator owns assigned checkouts. Both processes must be running. A writer going offline does not transfer ownership. Review the assigned diff before executing any new code. Stop writer ends further transfers for that peer. Reopening a paired transfer window alone does not start a stopped process.

For additional tasks from a coordinator session, POST JSON to the project service /delegate on loopback port 47830 using its exact Origin. Supply action newBuild, task, proof and optionally a unique JavaScript symbol. Read /history, /builds and /fleet for receipts. Check /state on port 47831 for the assigned checkout. Keep the primary checkout clean while scheduling. An interrupted claim needs inspection before retry. Use node dispatch.mjs park only for blocked observation jobs that have ceased work. Their preserved scopes remain exclusive.

## Coordinator backup

Use `node app/backup.mjs create <target>` to save the allowlisted coordinator state files with checksums, `verify` to check a copy and `restore` to put it back safely. It excludes job checkouts, device credentials and `remote.json`. Keep backups private. See docs/backup.md for the steps and limits.

## Independent project inbox

Control room → Inbox manages the independent project inbox on Legion. It stores projects and bounded task briefs in `.git/deebuff/workspace.json` on this coordinator and queues each brief as a reserved `PROJECT_V1` packet through the paired Legion channel. One starter brief starts a background Bash script on Legion. The script polls the paired service, creates a new Git folder under `C:\project` for a project or adds `tasks/<jobId>.md` to an existing folder, commits each new task file once, and reports DONE with the commit ID or BLOCKED with a reason. It runs no arbitrary commands and changes no existing folders. Task text is stored verbatim and appears on both PCs.

Open the Legion transfer window, run the one-time pairing if needed, then select Start inbox on Legion in the Inbox dialog and paste the brief into the supervised Legion Desktop chat. The Desktop agent fetches the brief, checks the script checksum, starts the script in a temporary directory and replies once. Later task packets are handled by the script; Desktop stops without running them. The inbox needs the Legion transfer window open and the background script running; stopping either pauses delivery.

Coordinator routes on port 47830: `GET /inbox` returns `{projects, profile}` where each project has `id`, `name` and jobs with `id`, `action`, `text`, `at`, `state` (`queued`, `delivered`, `blocked`), optional `sha`, `received` and `issue`. `POST /inbox` accepts JSON `{action:"project", name, text}` to create a project and its first task, `{action:"task", id, text}` to add a task to an existing project, or `{action:"setup"}` to queue the starter brief on Legion. POST errors return 409 with `{error}`; GET returns 503 with `{error}` when the board is unavailable. Each job stores its `ticket`, the brief ID used to match a receipt. Never put secrets, credentials or raw chat logs in a brief. Never print or copy the curl profile. Reports are claims by the paired device, not proof of the commit contents. Tests use temporary files and a fake sender and never call the paired device; run `node app/workspace.test.mjs`.

## Native Deck and project picker

`Deebuff Desktop.cmd` and `Deebuff CLI.cmd` open the native Windows Deck (`app/deck`). The Desktop launcher collects running paired Desktop profiles; the CLI launcher opens isolated CLI profiles A–D under `%LOCALAPPDATA%\Deebuff\cli\profiles` with `FREEBUFF_CONFIG_DIR` set for each child. The Deck starts no session and does not sign in. A second launch restores the existing Deck window.

The CLI Deck reads the selected project from `%LOCALAPPDATA%\Deebuff\cli\selected.txt` and shows the path in the window title. It accepts the default `C:\project\freebuff\local` root or one immediate local folder inside it. A missing, deleted or outside folder shows "Pick a project again" and does not launch a session. Each new `Deebuff CLI.cmd` run writes `DEEBUFF_PROJECT_ROOT` (or the default root) to `selected.txt` from `app/deck/start.ps1`.

Click Projects in the Deck, or run `app/picker/Projects.cmd`, to open the optional PowerShell 5.1 WinForms chooser. It lists immediate non-link folders under `C:\project\freebuff\local`, puts recent names first (`%LOCALAPPDATA%\Deebuff\recent-projects.txt`), filters as you type, creates one safe child folder when asked and opens `Deebuff CLI.cmd` with `DEEBUFF_PROJECT_ROOT` set for that child only. It starts no CLI session or account change by itself. Run `npm run test:deck` and `npm run test:picker` for the fictional checks. The picker window itself needs a person to try it.

## Studio

`Start Studio.cmd` opens Studio at http://127.0.0.1:47829/ for one paired Alienware workspace. The local server binds loopback only and reaches Alienware at 10.0.0.157 with the private key `~/.ssh/deebuff_omarchy` and a host key already verified in OpenSSH. The remote side runs one restricted `deebuff-projects` command from `authorized_keys`; `app/studio/host.mjs` handles bounded JSON requests only and runs no shell. Install or refresh it from the generated `DEEBUFF-SERVER-V1` card in `app/studio/install.mjs`, which reports the Linux username through the paired result channel.

Studio stores projects under `~/Deebuff` on Alienware. Each project is a small Git folder with tasks in `.deebuff.json` in states `queued`, `review` and `done`; account labels A, B and C organize tasks without signing in or starting agents. The handoff strip relays the current paired assignment and its newest report. Test the local logic and host fixture with `npm run test:studio`; live SSH behaviour needs the paired Alienware.

## Public site

The public showcase is a static single-page site at https://dee-zj4175.freebuff.site (preview: https://dee-zj4175-preview.freebuff.site; site ID `ca186d06-2397-49ad-8c93-092b073a92c3` in `site/site.json`). It serves only the files in `site/public` through `site/worker.mjs` and renders a copy of the fictional weekend fixture. It has no backend, no sign-in, no tracking and no external requests. The Worker adds a strict Content-Security-Policy and rejects methods other than GET and HEAD. Test it locally with `npx --yes wrangler@4.173.1 dev --config site/wrangler.jsonc --ip 127.0.0.1 --port 8787`. Deploy the preview first, check it, then deploy and publish production. See `site/README.md` for the manifest and checks. Never put real machine data, private profiles, pairing commands or credentials in the site.
