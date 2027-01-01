GATE: PASS d0cc4fae7e757e52509aef93c4afd6696fc170bf

# Release candidate 3.5.0

The commit above is the one that was tested. This branch adds only the `gate/` folder to it. Tested on 31/12/2026 and 01/01/2027 on stock Ignition 8.3.10 gateways, each one new for its suite and removed afterwards. No test was skipped or retried.

| Suite | What it is | Build of the commit | Release zips |
| ----- | ---------- | ------------------- | ------------ |
| standard | a gateway that has never seen the projects | 120 of 120 | 120 of 120 |
| upgrade | v3.4.1 installed, set up and used, then the new zips over it | 121 of 121 | 121 of 121 |
| edge | each Edge zip on a new Edge gateway | 123 of 123 | 123 of 123 |
| edge-upgrade | the v3.4.1 Edge zips, then the new ones | 127 of 127 | 127 of 127 |
| rollover | shift change, hour, midnight and purge | 11 of 11 | not run |
| edge-rollover | the same on Edge | 10 of 10 | not run |

The first four suites ran again and again, on the build of the commit, with the clock of the gateway, the browser and the tests going from 23:00 to 01:00, over the end of a month and of a year: 14 suite runs, 1,714 of 1,714 tests passed.

The release zips differ from the build of the commit in `project.json` only: title and description.

| Gate | Result |
| ---- | ------ |
| Lint | 0 new findings, 0 in the baseline, 42 excepted in `lint.json` with reasons |
| Accessibility | 0 findings on 9 pages in each of Ignition's six themes, less the exceptions in `a11y.json` |
| Page scroll at 1366x640 | no page scrolls |
| Screens at 1366x640 and 1920x1080 | part of every suite but the rollovers; what is measured is in `tests/screens.js`: page scroll, stray inner scroll bars, and text clipped by its box on any side, in tables and charts as well. Ignition's own tables, tag browser, Power Chart and alarm table may scroll inside themselves |
| Test inventory | 84 actions, 84 covered, 0 uncovered |
| README | passed, compared with v3.4.1 |

- `RELEASE-NOTES.md`: a draft of the notes for the release.
- `zips/` and `SHA256SUMS`: the four release zips.
- `breaks.md`: the tests, each shown to fail with the thing it checks broken.
- `logs/build/`, `logs/release-zips/`, `logs/across-midnight/`, `logs/package.txt`: the runs and the release build.

Every failure on the way was explained and fixed in a commit that says what was wrong, so there is no `flakes.md`.

## Not proven

- Any Ignition version but 8.3.10, and a gateway whose tag or history load is heavier than the demo's own.
- An upgrade from a release older than v3.4.1.
- Custom themes, and the Designer.
- Ignition's own answer to a field can stall when two fields are left within some 20 ms, which no person does. The tests leave one at a time.

## Small faults known

- KPI Overview at about 1600x1000: the hour labels under the bar chart touch each other.
