RESULT: IN PROGRESS

# Release candidate 3.5.0: progress report

Written 29/12/2026, 15:55 UTC. Branch with the work: `cloud/finish`, at `623b56febd58d886a7859c36fa10a403ffecf838`. `cloud/rc-3.5.0` is not cut yet.

## The matrix at that commit

Each row is a fresh, stock 8.3.10 gateway, removed afterwards. Nothing was skipped or retried.

| Suite | What it is | Result |
| ----- | ---------- | ------ |
| standard | a gateway that has never seen the projects | 107 of 107 passed |
| upgrade | v3.4.1 installed, set up and used, then the new zips over it | 108 of 108 passed |
| edge | each Edge zip on a new Edge gateway | 109 of 109 passed |
| edge-upgrade | the v3.4.1 Edge zips, then the new ones | 113 of 113 passed |
| rollover | shift change, hour, midnight and purge | 11 of 11 passed |
| edge-rollover | the same on Edge | 10 of 10 passed |

Those runs used the development build. The release build then passed every gate of the shared script (readme, accessibility, lint, layout, test inventory) and made the four zips, which differ from the tested build in `project.json` only: title and description.

**Running now:** standard, upgrade, edge and edge-upgrade again, on the four release zips themselves.

## Failed since the last report, and fixed

Projects:

- The shift schedule popup could edit another line than its title named, when it was opened straight after a line was chosen.
- Set Rate used the figures a rate had when it was chosen, not the ones it has now.
- The hour and the shift in progress when Setup runs were never recorded.
- Edge: the hourly figures could not be read once a live hour stood beside the seeded ones.
- After an upgrade, KPI's Setup sometimes failed: it ran a config scan it did not need, which restarted the database under it.
- The target readout beside the slider showed 28% for 29%.

Tests, each explained in its commit: a value read or typed over before it had arrived; a chart measured while it was still growing into place; one test writing a counter another reads; a hidden field counted as a bar; a second alarm on the same tag.

## Left before the candidate is cut

1. The four runs on the release zips.
2. The last break records, for tests whose break was not yet written down.
3. `cloud/rc-3.5.0` with `gate/GATE.md`, the four zips, their SHA256 and the records.

## Packaging

- Both projects carry the stock `ignition/global-props`. The copy they carried named a default database (`Examples`) and default tag provider (`Launchpad`). Nothing used either: `tools/check_connections.py` reads every named query, script and binding and fails the build if one names no connection.
- `package.sh` is a wrapper round the shared `modules/package-project.sh`, unchanged, run once per project. The shared script lacked nothing: a second project is a second run, and the Edge zip is its `pkg_postbuild` hook.
- An overwrite import replaces everything in the project, Project Properties included. A user who changed theirs will find them back at identity provider `default`, no default database, no default tag provider and sign-in redirect on, and has to set their own again. The README says so. Their notes, rates, dashboards and history stay: they are not in the project.
- Edge refuses a project import, so its zips go into the Edge project folder by hand. That replaces the same things.

## Sign-in

Neither OEE nor KPI is in the demo dashboard's catalogue, so nothing was added to either project.

## Inventory

`docs/TESTING.md` lists 75 actions: 75 covered, 0 uncovered.

## Needs a person

- The release itself: tag, notes and assets.
- After an upgrade from v3.4.1 the gateway needs one restart. Setup asks for it; the release notes should too.
- CI: the tests are not wired in. The zips are built by the shared script in a private repository, so a workflow here could not build them without a secret. The lint workflow stays as it was.
- Tested on 8.3.10 only, not on an older 8.3.
