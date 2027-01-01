# Helper scripts

Working aids, not part of the release. They assume a work folder at `/tmp/lp-work`; copy them there first.
Set before use: `LP_LOGIN` (user:password of the throwaway test gateway, as in `tests/lib.js`), `WORKSPACE` (checkout of the
author's workspace, which holds the shared build script), `TOOLKIT` (the shared toolkit with the accessibility checker) and
`CATALOGUE` (the dashboard's list of projects, which the release build reads). Replace `/path/to/demo-launchpad-au`.

| File | Use |
| ---- | --- |
| `build.sh` | Development build of the four zips into `dist/`, without the slow gates |
| `redo.sh`, `redoedge.sh OEE` or `KPI` | Build, put the files on the gateway that is up, rescan. The gateway takes a changed file only after the folder is emptied first, as these do |
| `marks.sh [suite ...]` | The suites through the shared marking script, one gateway each. All six take about an hour |
| `all.sh` | The end run: six suites, release build with its gates, the four suites on the release zips. Stops at the first failure. About two hours: start it detached |
| `release.sh`, `relrun.sh` | Its two later parts |
| `ax.sh [theme]`, `axsum.py` | Accessibility check per theme, and its findings by colour pair |
| `breaks.js <batch ...>`, `batches.js` | Put a break on the gateway that is up, run its test, put the original back. Unzip the current `dist/OEE.zip` and `dist/KPI.zip` into `pkg/OEE` and `pkg/KPI` first |
| `mkbreaks.py` | Writes `breaks.md` from `records/` |
| `unit7.js <seconds>` | Fills the rate form as it opens, over and over, and counts what is lost |
| `records/` | What the break demos printed; `breaks.md` is the text for `gate/breaks.md` |
| `env.sh` | What the others need set |
| `pics.js <folder>` | The README's seven pictures |
| `mkzips.py <name>` | Copies of the four zips with one thing broken, for the breaks that need an install |
| `midnight.sh` | The four suites, again and again, on a clock from 23:00 to 01:00. Start it as an hour begins |
| `release-notes-draft.md` | The notes for the release |
| `end.sh` | The whole end run at HEAD: matrix, release build, release zips, midnight. Two gateways at a time; started again, it goes on where it stopped |
| `up.sh`, `putzip.sh <zip> <project>` | Docker and the workspace mount after a restart of the machine; a zip's files onto the gateway that is up |
