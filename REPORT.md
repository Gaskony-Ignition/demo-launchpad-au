REVIEWFIX: IN PROGRESS

# Release candidate 3.5.0

The independent review found the candidate at 0723db3 not ready (`REVIEW.md` on `cloud/rc-3.5.0-review`). Every point is being fixed on `cloud/finish`; what follows describes the candidate as reviewed, and is not a pass.

29/12/2026. The candidate is `cloud/rc-3.5.0`, at the commit above. It is the tested commit, `3ac10f0e0c1ff665665d86ad3b2e3432fb847f80` (`cloud/finish`), plus the `gate/` folder: `GATE.md`, the four zips, `SHA256SUMS`, `breaks.md` and the logs. Nothing was tagged, released or merged, and no pull request was opened.

## The matrix

Each suite ran on a new, stock 8.3.10 gateway, removed afterwards. Nothing was skipped or retried.

| Suite | What it is | Build of the commit | Release zips |
| ----- | ---------- | ------------------- | ------------ |
| standard | a gateway that has never seen the projects | 107 of 107 | 107 of 107 |
| upgrade | v3.4.1 installed, set up and used, then the new zips over it | 108 of 108 | 108 of 108 |
| edge | each Edge zip on a new Edge gateway | 109 of 109 | 109 of 109 |
| edge-upgrade | the v3.4.1 Edge zips, then the new ones | 113 of 113 | 113 of 113 |
| rollover | shift change, hour, midnight and purge | 11 of 11 | not run |
| edge-rollover | the same on Edge | 10 of 10 | not run |

The release zips differ from the build of the commit in `project.json` only: title and description.

Earlier rounds of this matrix failed, on real races as well as on test faults. Each failure was explained and fixed in a commit on `cloud/finish` that says what was wrong, and the whole matrix then ran again. None is unexplained, so there is no `flakes.md`.

## Gates

| Gate | Result |
| ---- | ------ |
| Lint | pass: 0 new, 0 in the baseline, 44 excepted in `lint.json` with reasons |
| Accessibility | pass: 0 findings on 9 pages, dark theme, less the exceptions in `a11y.json` |
| Page scroll at 1366x640 | pass |
| Screens at 1366x640 and 1920x1080 | pass, in every suite but the rollovers |
| Test inventory | pass |
| README | pass; its check of the screenshots against the last tag did not run, as the clone here had no tags |

## Packaging

- Both projects carry the stock `ignition/global-props`. The copy they carried named a default database (`Examples`) and default tag provider (`Launchpad`). Nothing used either: `tools/check_connections.py` reads every named query, script and binding and fails the build if one names no connection.
- `package.sh` is a wrapper round the shared `modules/package-project.sh`, unchanged, run once per project. The shared script lacked nothing: a second project is a second run, and the Edge zip is its `pkg_postbuild` hook.
- An overwrite import replaces everything in the project, Project Properties included. A user who changed theirs will find them back at identity provider `default`, no default database, no default tag provider and sign-in redirect on, and has to set their own again. The README says so. Their notes, rates, dashboards and history stay: they are not in the project.
- Edge refuses a project import, so its zips go into the Edge project folder by hand. That replaces the same things.

## Sign-in

Neither OEE nor KPI is in the demo dashboard's catalogue, so nothing was added to either project.

## Inventory

`docs/TESTING.md` lists 75 actions: 75 covered, 0 uncovered. `gate/breaks.md` on the candidate shows the tests failing with the thing they check broken.

## Needs a person

- The release itself: approval, tag, notes and assets.
- For the release notes: after an upgrade from v3.4.1 the gateway needs one restart. Setup asks for it.
- For the release notes: an overwrite import puts Project Properties back to the zip's (see Packaging).
- CI: the tests are not wired in. The zips are built by the shared script in a private repository, so a workflow here could not build them without a secret. The lint workflow stays as it was.
- Tested on 8.3.10 only, not on an older 8.3.
