# Release candidate 3.5.0: progress report

Branch with the work: `cloud/finish`. The candidate will be `cloud/rc-3.5.0`.

## Packaging

- Both projects carry the stock `ignition/global-props`. The copy they carried named a default database (`Examples`) and default tag provider (`Launchpad`). Nothing used either: `tools/check_connections.py` reads every named query, script and binding and fails the build if one names no connection.
- `package.sh` is a wrapper round the shared `modules/package-project.sh`, unchanged, run once per project. The shared script lacked nothing: a second project is a second run, and the Edge zip is its `pkg_postbuild` hook.
- The version is in `VERSION` (3.5.0).
- An overwrite import replaces everything in the project, Project Properties included. A user who changed theirs will find them back at identity provider `default`, no default database, no default tag provider and sign-in redirect on, and has to set their own again. The README says so. Their notes, rates, dashboards and history stay: they are not in the project.

## Sign-in

Neither OEE nor KPI is in the demo dashboard's catalogue, so nothing was added to either project.

## Faults found by the tests and fixed

- Setup's resources were unsigned, so every config scan restarted the tag provider and the tags logged tens of thousands of errors. Setup now has the gateway sign them. An upgraded gateway needs one restart; Setup asks for it.
- No live hour was recorded on any OEE line: the five-minute self-heal ran in the same second as the hourly rollover.
- On Edge, Setup seeded history for 3 of KPI's 61 tags, because it ran before the tags had values.
- A KPI page opened before Setup kept empty charts and an empty dashboard list until a reload.
- "Point OPC to PDS" wrote a wrong item path into every simulator tag and stopped them.
- Check called a gateway not ready after a rate was set on a line, and on a gateway with OEE alone.
- Both WebDev routes answered an authenticated caller with an error 500.
- The bar chart's date fields were in US format with 12-hour times.
- The editor, popups and several pages were cut off or scrolled at 1366x640.

## In progress

Action inventory and tests, screens, Edge, gates.
