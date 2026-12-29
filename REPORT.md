# Release candidate 3.5.0: progress report

Branch with the work: `cloud/finish`. The candidate will be `cloud/rc-3.5.0`.

## Packaging

- Both projects carry the stock `ignition/global-props`. The copy they carried named a default database (`Examples`) and default tag provider (`Launchpad`). Nothing used either: `tools/check_connections.py` reads every named query, script and binding and fails the build if one names no connection.
- `package.sh` is a wrapper round the shared `modules/package-project.sh`, unchanged, run once per project. The shared script lacked nothing: a second project is a second run, and the Edge zip is its `pkg_postbuild` hook.
- The version is in `VERSION` (3.5.0).
- Overwrite import of the new build over v3.4.1 on 8.3.10: every resource on the gateway matches the zip.

## Sign-in

Neither OEE nor KPI is in the demo dashboard's catalogue, so nothing was added to either project.

## In progress

Action inventory and tests, screens, Edge, gates.
