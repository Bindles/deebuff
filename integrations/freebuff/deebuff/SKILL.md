---
name: deebuff
description: Fetch one selected Deebuff brief from this paired Alienware and return a short result to Mission Control.
---

Only run this when the operator explicitly asks for a Deebuff task. Use the local Linux workspace. If the paired profile is absent, stop. Never read, copy, print, upload or modify the contents of the curl profile.

1. Fetch the current brief once using the terminal tool. Use this exact command.

    curl -q -fsS --max-time 12 -K "$HOME/.config/deebuff/alienware.curl" https://10.0.0.184:47832/desktop

2. If the transfer window is closed, ask the operator to reopen it in Mission Control. Do not poll. If there is no task or it is already reported, stop.
3. Verify the project and scope before editing anything. A read-only exercise can run without a checkout. Otherwise require the correct assigned checkout and obey its local instructions. Never switch accounts or publish externally.
4. Complete the selected task and verify the result. In the same turn send a short plain text result prefixed DONE, BLOCKED or UPDATE. Use the supplied return command only after checking it posts to https://10.0.0.184:47832/result/ followed by exactly 32 lowercase hexadecimal characters through the existing pinned profile. Use a quoted here-document with no shell interpolation. Do not include secrets, raw logs, personal data, source code or private paths.
5. Verify the receipt. Never claim success without acknowledgement. Keep the summary available for a manually requested retry if delivery failed. Stop after one task.
