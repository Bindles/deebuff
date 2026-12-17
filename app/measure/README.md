# Compare local memory

Double-click Compare.cmd. With one set of accounts open, press Measure after the same idle period each time. Repeat with the same projects and account count in the other client. Keep the Deck row separate or add it once to the client total for a full comparison. Record three samples per configuration and compare medians. The tool saves nothing.

CLI processes under %LOCALAPPDATA%\Deebuff\cli\node_modules\ are detected by executable path. For additional CLI processes, enter the root process IDs from Task Manager Details. Select only the relevant worker roots. A shared terminal parent can include unrelated processes. A blank field uses automatic detection only.

The snapshot uses Win32_Process.PrivatePageCount in bytes divided by 1,048,576. This measures committed private memory, excluding shared and GPU memory. Resident RAM, remote resource use and response times need separate tests. Every visible Freebuff.exe is classified as Desktop by name unless identified as CLI by path or explicit PID. The nearest recognized ancestor wins. Missing parents, process churn and reused IDs can affect attribution. The meter checks parent start times and rejects missing explicit IDs. It never launches clients, reads command lines or records account information.

Run test.ps1 with Windows PowerShell for fictional process fixtures.
