# Release candidate 3.5.0: progress report

Branch with the work: `cloud/finish`. The candidate will be `cloud/rc-3.5.0`.

## Packaging

- Both projects carry the stock `ignition/global-props`. The copy they carried named a default database (`Examples`) and default tag provider (`Launchpad`). Nothing used either: `tools/check_connections.py` reads every named query, script and binding and fails the build if one names no connection.
- `package.sh` is a wrapper round the shared `modules/package-project.sh`, unchanged, run once per project. The shared script lacked nothing: a second project is a second run, and the Edge zip is its `pkg_postbuild` hook.
- The version is in `VERSION` (3.5.0).
- An overwrite import replaces everything in the project, Project Properties included. A user who changed theirs will find them back at identity provider `default`, no default database, no default tag provider and sign-in redirect on, and has to set their own again. The README says so. Their notes, rates, dashboards and history stay: they are not in the project.
- Edge refuses a project import, so its zips go into the Edge project folder by hand. That replaces the same things.

## Sign-in

Neither OEE nor KPI is in the demo dashboard's catalogue, so nothing was added to either project.

## Fixed on the way

- Setup signs the resource files it writes. Unsigned, they were applied again on every config scan, which restarted the tag provider. A gateway set up by v3.4.1 needs one restart after the upgrade; Setup asks for it.
- The self-heal schedule no longer runs into the hourly rollover, which kept live hours from being recorded.
- Setup seeds every KPI tag's history, on Edge too, and fills in tags an older seeding missed.
- Edge: choosing long periods no longer fills the default 1 GB heap; a saved dashboard keeps its grid spacing.
- A KPI page opened before Setup, or straight after it, fills in by itself.
- Check no longer calls a gateway not ready after a rate is set, or when OEE is there without KPI.
- Both WebDev routes answer an authenticated caller, and still refuse everybody else.
- Dates in the KPI bar chart are DD/MM/YYYY HH:mm. Every screen is complete at 1366x640.

## Tests

`docs/TESTING.md` lists 74 actions: 74 covered, 0 uncovered. The tests drive the real page on a throwaway 8.3.10 gateway, Standard and Edge.

## In progress

Rollover runs, then the full matrix on the final commit, the release zips and the gates.
