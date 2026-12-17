# Project picker

Double-click `Projects.cmd` on Windows to open a small project chooser. It lists immediate non-link folders in `C:\project\freebuff\local`, recent names first, and filters as you type. Enter a new safe name and press Create and open to make the folder. Open in CLI Deck starts `Deebuff CLI.cmd` from the repository root with `DEEBUFF_PROJECT_ROOT` set to the chosen folder for that child only.

The picker starts no CLI session itself, keeps no account data and does not launch Freebuff. Recent names are stored in `%LOCALAPPDATA%\Deebuff\recent-projects.txt`. Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File test.ps1` for fictional tests of names, links, containment, collisions and the child environment. The visual window is not covered by those tests.
