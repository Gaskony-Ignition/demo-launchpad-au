GATE: PASS 3ac10f0e0c1ff665665d86ad3b2e3432fb847f80

# Release candidate 3.5.0

The commit above is the one that was tested. This branch adds only the `gate/` folder to it. Tested on 29/12/2026 on stock Ignition 8.3.10 gateways, each one new for its suite and removed afterwards. No test was skipped or retried.

| Suite | What it is | Build of the commit | Release zips |
| ----- | ---------- | ------------------- | ------------ |
| standard | a gateway that has never seen the projects | 107 of 107 | 107 of 107 |
| upgrade | v3.4.1 installed, set up and used, then the new zips over it | 108 of 108 | 108 of 108 |
| edge | each Edge zip on a new Edge gateway | 109 of 109 | 109 of 109 |
| edge-upgrade | the v3.4.1 Edge zips, then the new ones | 113 of 113 | 113 of 113 |
| rollover | shift change, hour, midnight and purge | 11 of 11 | not run |
| edge-rollover | the same on Edge | 10 of 10 | not run |

The release zips differ from the build of the commit in `project.json` only: title and description.

| Gate | Result |
| ---- | ------ |
| Lint | 0 new findings, 0 in the baseline, 44 excepted in `lint.json` with reasons |
| Accessibility | 0 findings on 9 pages, dark theme, less the exceptions in `a11y.json` |
| Page scroll at 1366x640 | no page scrolls |
| Screens at 1366x640 and 1920x1080 | part of every suite but the rollovers: no page scroll, no stray inner scroll bar, nothing cut off |
| Test inventory | 75 actions, 75 covered, 0 uncovered |
| README | passed; its check of screenshots against the last tag did not run, as the clone had no tags |

- `zips/` and `SHA256SUMS`: the four release zips.
- `breaks.md`: the tests, each shown to fail with the thing it checks broken.
- `logs/build/`, `logs/release-zips/`, `logs/package.txt`: the runs and the release build.

Every failure on the way was explained and fixed in a commit that says what was wrong, so there is no `flakes.md`.
