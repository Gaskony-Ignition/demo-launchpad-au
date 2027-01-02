REVIEWFIX: IN PROGRESS

**02/01/2027: the product fix is ready and can be reviewed:** 95f7b1b821a37e61fb921cf5da7d1d594f836b31 on `cloud/finish`, where the whole gate is running. It takes the place of 754dbe3f9f4e2886147d3c39eaa1396b62dfb6ed and 3dee134d2aaf3b23f572e903e644657b3d590324. Two changes to the product since the first of them, both found by the gate:

- Edge's file store, in both projects, swaps a file in whole. It wrote over it in place, and a gateway killed in that moment could lose a day's record.
- A PLC counter that goes back to zero in the moment the line starts is not counted twice.

The stop suite has passed twice on each edition at this commit's code. The third candidate will be `cloud/rc-3.5.0-c`. If the gate finds something, the commit here changes.

What to expect of it:

- **A start inside an hour, a shift or a day.** The row goes on: start, starting counts, rates and change times stay, and what is counted after is added. That holds over a stop and a kill in one shift, with the PLC's counter back at zero. Line View's hour, shift and day go on too, within a minute of the start. Nothing is made up for the time off. What was counted after the last whole minute before a stop, less than a minute of it, is not kept.
- **A start in a later hour or shift.** The new rows are there within a minute, without Setup, also when the shift before has the same name and after three days off. A shift that was cut off is closed with its own figures. Its end is the last moment it was counted, which is a real time and not a made-up one. Open rows from v3.4.1 hold no figures and are left as they are.
- **Setup** opens a row that is missing. It fills the gap before the last start even when the gateway has been back for a while, and leaves an hour it ran in alone.
- **A shift switched off and on twice within a minute**, by tag or in Settings, has one open row.
- **Manage Rates.** One cause was found for a delete that took a rate that was not clicked: the scripts of two quick clicks run at the same time, and the form followed the table's selection. The question could also still show the name before. It names a rate only while the form is on it.
- **The rate left in the list** was not a lost delete. A test that failed had not taken its own rate out. The tests clean up when they fail now.
- **Script errors during a stop** come from two scripts of the tag type, unchanged since v3.4.1: Ignition takes the tags away under them while they run, and they read nothing. They write nothing. The stop test allows those two and no other. Changing them would change the tag definitions of every gateway for no gain.

Already run on both editions, on builds up to this one: install, setup and oee suites, the stop suite, and three days off with a shifted clock.

What follows describes the second candidate.

Reviewed candidate: a3b797395cdcba71a47e6bb238c495a92834e7e6

# Release candidate 3.5.0, second

01/01/2027. The candidate is `cloud/rc-3.5.0-b`, at the commit above: the tested commit 7148337329ddc4826934c96329a8297977ad200a (`cloud/finish`) plus the `gate/` folder. `cloud/rc-3.5.0`, the one that was reviewed, is untouched. Nothing was tagged, released or merged, and no pull request was opened.

## What passed, all at that commit

| Run | Result |
| --- | ------ |
| The matrix, six suites | 532 of 532 |
| The release build: README, lint, accessibility in six themes, page scroll, test inventory | all pass; 87 actions, 87 covered |
| The four suites on the release zips | 511 of 511 |
| The four suites across midnight, 23:44 to 00:10 | 511 of 511 |

## The review's points

- **Decimals cut to whole numbers.** Reproduced through the page, and the cause is as the reviewer read it: the database driver gives a whole column the type of its first row that is not empty. It went further than the review saw: what was made and rejected is cut too, and Production Summary shows it. Every OEE query reads its numbers AS REAL now, so a database v3.4.1 made is right as well, with nothing to convert. KPI has no query that reads such a number. Edge, whole number first and decimal second, was right before and is tested now. A rate v3.4.1 already saved as 7 stays 7 until it is typed again; the notes say so.
- **Setup replacing history.** It did, and it was lost work: with nothing recorded for three hours it deleted every hour and shift row, and KPI's samples, and wrote demo data. It fills the gap now and deletes nothing, on both editions. The `seedHistory` route and **Re-seed history** still start afresh, on purpose.
- **Setup within two seconds of an import.** That is v3.4.1's own code still running, so no new release can stop it. The open page changes over by itself about a second after the import, and then only the current page's header button is coloured. The notes and the README say to wait for that.

Each has tests in the browser, in both orders, against figures worked out by hand, and after an upgrade from v3.4.1. Each was seen to fail on the build without the fix; `gate/breaks.md` has the output.

## Found on the way

- A fault of this round's own, caught by the install test and fixed: Top Production lost its percentages.
- One failure in the first matrix, on Edge, explained and fixed in the tests. Ignition now and then holds an answer until the session does anything at all. A test pressed Save in the same instant as a widget was being drawn and then did nothing. All 5 cases caught were stored at the next click. With the tests working one step at a time: none in 509, against 5 in some 300.

## Small faults for the next version

- KPI Overview at about 1600x1000: the hour labels under the bar chart touch each other.

## Not proven

- Any Ignition version but 8.3.10; an upgrade from before v3.4.1; custom themes; the Designer.
- The gap after a gateway was off is made in the tests by taking the rows of those hours away, not by leaving a gateway off. On Edge, KPI's historian takes no deletions, so there the test shows only that a whole history is left alone.
- The rollover suites ran on the build of the commit, not on the release zips, which differ in `project.json` only.

## Needs a person

- An independent review of this candidate, then the release itself: approval, tag, notes and assets.
- Commits of earlier sessions on these branches have working links in their messages. `main` has none: squash the release onto it and it stays so.

# Resume

Nothing is left to run. To run anything again: "How gateways and suites run here" and "Traps" below, and `resume/README.md`. `resume/end.sh` is the whole end run, two gateways at a time, and goes on where it stopped.

# The round before

Reviewed candidate: 0cc25708bfe0ca014fd2c29be44eb447bf0531e8

# Release candidate 3.5.0

01/01/2027. The candidate is `cloud/rc-3.5.0`, at the commit above. It is the tested commit, d0cc4fae7e757e52509aef93c4afd6696fc170bf (`cloud/finish`), plus the `gate/` folder: `GATE.md`, `RELEASE-NOTES.md` (a draft), the four zips, `SHA256SUMS`, `breaks.md` and the logs. Nothing was tagged, released or merged, and no pull request was opened.

## What passed, all at that commit

| Run | Result |
| --- | ------ |
| The matrix, six suites | 512 of 512 |
| The release build: README, lint, accessibility in six themes, page scroll, test inventory | all pass; 84 actions, 84 covered |
| The four suites on the release zips | 491 of 491 |
| The four suites with the clock going from 23:00 to 01:00 | 14 runs, 1,714 of 1,714 |

## The review

Every point of `REVIEW.md` is fixed and has a test, 17 (`GATE.md`) with this candidate. The table in the last section says where.

## Found and fixed since the review

- **An upgrade could put line rates and multipliers back to stock**, now and then. Setup took a running gateway for a new one when the simulator's counters read nothing for a moment. v3.4.1 judges the same way.
- **On the first two days of a month Setup left out the KPI history of the month before**, and said it was complete. v3.4.1 does the same.
- **The header could light the wrong button** after going to a page by its address.
- **A trend's last hour lost a digit** in one hour of three.
- Tests that were wrong, each explained in its commit: the count of yesterday's KPI samples, the restart on Edge, the date range around midnight, the emptied chart, two fields left at once.

## Small faults for the next version

- KPI Overview at about 1600x1000: the hour labels under the bar chart touch each other.

## Not proven

- Any Ignition version but 8.3.10; an upgrade from before v3.4.1; custom themes; the Designer.
- The rollover suites ran on the build of the commit, not on the release zips, which differ in `project.json` only.
- The upgrade fault was met once by chance and then reproduced on purpose. The upgrade was repeated 10 times on the build with that fix, and the rates were kept in every run since.

## Needs a person

- The release itself: approval, tag, notes and assets. The notes say what they have to: one restart after v3.4.1, Project Properties reset by an overwrite import, 8.3.10 only.
- Commits of earlier sessions on `cloud/finish` and `cloud/rc-3.5.0` have working links in their messages. `main` has none: squash the release onto it and it stays so.
- An independent review of this candidate has not been done.

# Resume

Nothing is left to run. To run anything again: the sections "How gateways and suites run here" and "Traps" below, and `resume/README.md`.

# The work as it went

What follows is the earlier report, kept for its detail. Where it says something is still to do, it has been done.

## The review, point by point

Numbers are the review's: B for blocking, then 1 to 17. A test in brackets is the one that covers the fix.

| Point | State |
| ----- | ----- |
| B1 Setup overwrites the shifts | Fixed (`setup.js` pressed again; both upgrades in `install.js`). Setup writes the roster only on a line that never had one: all three shifts off, at the times the tag definition starts with, on a line never started. A user who switches every shift off still has the times Setup gave, and a started line. The `setupShifts` route is the deliberate reset. **Standard upgrade not run yet** |
| B2 Production Summary cut off | Fixed (`screens.js`, now also left and right, in tables, headings and charts). It found more, fixed too: the shift table, dashboard charts, alarm table, Trending |
| B3 contrast in light themes | Fixed (`a11y.json` lists all six themes, which the release build checks) |
| 1 chosen page and mode | Fixed (`oee.js`, `kpi.js` headers and modes, by the colour painted) |
| 2, 3 blank and used rate names | Fixed, refused with a message (`oee.js` rates can be added) |
| 4 unit label | Fixed (same test) |
| 5 Historical axis | Fixed (`oee.js` realtime intervals) |
| 6 Dashboard 2 labels | Fixed (`screens.js`) |
| 7 Q label | Fixed (`screens.js`): a letter shows only where it fits |
| 8 HTTP 500 on Edge | Fixed (every test fails on an error 500). Cause: Trending was saved with its tag browser at a history provider Edge does not have, and asked for it before the binding gave the right one |
| 9 restart request | Fixed (`setup.js` ask for that restart; `install.js` upgrades) |
| 10, 11 around midnight | Tests corrected. **Not yet run between 23:00 and 01:00** |
| 12 the lost unit | Fixed (`oee.js` as soon as the rate form opens). A product fault, reproduced 7 times in 987: the form was shown about 100 ms before its defaults, which then landed on what was typed. It is filled first now. The long loop (`resume/unit7.js`) has not been run again on the fix |
| 13, 14, 15 | Fixed (`install.js`; `oee.js` rates; `kpi.js` alarm) |
| 16 missing actions | Fixed: `docs/TESTING.md` lists 82, each with a test |
| 17 `GATE.md` | Not started: it is written with the new candidate |

Also fixed on the way: deleting a rate straight after another could delete the wrong one; a KPI sparkline began with a zero nobody read, for some minutes of each quarter hour; both lines of a KPI trend had one colour.

## What is left, in order

1. Run the standard upgrade and `dashboard` on standard, which this code has not been through.
2. Run `unit7.js` for about 8 minutes on the fix: none lost is the answer wanted.
3. Break demos still missing: the upgrade with the old roster behaviour; the restart request; Trending's saved path (Edge); the light ink (accessibility check); the self-heal guard in `rollover.js`. Those done are in `resume/records/`, and all fail as they should.
4. Take the README pictures again: headers, buttons and charts look different.
5. All six suites on fresh gateways at one commit, and one round with the container's time zone set so its clock runs from 23:00 to 01:00. `tests/run.sh` sets a zone only for `rollover`; it needs a way to take one.
6. The release build with its gates, then standard, upgrade, edge and edge-upgrade on the four new zips.
7. The candidate: `cloud/rc-3.5.0` goes forward from its present commit, never by force. Merge `cloud/finish` into it, replace `gate/`, and do not repeat "nothing cut off" beyond what the test checks. Then `REVIEWFIX: DONE <sha>` here.

### Progress, 31/12/2026

- Step 1 done, at 74bdeda: standard upgrade from the published v3.4.1, all six suites, 117 of 117 (`install` 5, `setup` 22, `oee` 22, `kpi` 24, `dashboard` 7, `screens` 37). The shifts, rate, multiplier, notes, dashboard and history set on v3.4.1 are all kept.
- Step 2 done: `unit7.js` for 8 minutes, 0 lost of 994.
- Step 3 done: every missing break is caught (old roster, reseeded history, the restart request, Trending's saved path on Edge, the light ink, the self-heal guard at midnight).
- Step 4 done: seven new pictures. Taking them showed a fault, fixed in 1503fdf with a test in `oee` and `kpi`: after going to a page by its address and back by a header button, the button of the page before stayed lit.
- c3f6416: `LP_CLOCK=23 tests/run.sh ...` runs across a midnight. The upgrade test's count of yesterday's KPI samples was always 1, so it proved nothing; it counts properly now.
- The first tries at 23:00 to 01:00 found faults; the round starts over once they are proven fixed:
  - On the first two days of a month, Setup seeded KPI history for the days since the month began and dropped the rest, and still said it was complete (v3.4.1 does the same). It seeds all 48 hours now, and they show. The same fix fills a chart whose range ends before the install.
  - Tests: Line View prints one date, not two, when the last 24 hours fall on one day. On Edge, KPI's tests never did the restart that Update tags asks for, so two screens failed at any hour.

- The round also caught, once, an upgrade that put every line's rate and multipliers back to stock. Setup took the gateway for a new one because the simulator's counters read nothing at that moment. Fixed in b51e17c; the new test in `setup` shows exactly that loss on the old build.
- The round ran from 23:00 to 00:58 on its clock at a4556a3, over the end of the month and the year: three rounds of the four suites, 12 of 12 passed. A 13th, past 01:00, found the last label of a trend clipped by a digit, as it was in one hour of three. Fixed in the commit after it, with a check that does not depend on the hour.
- At 5892277 (the last commit of `cloud/finish`): the matrix passed, six suites, 512 of 512. The release build passed all its gates. The four suites on the release zips passed, 491 of 491.
- The round at 5892277 then failed once in 855 tests, on Edge: a rate's Save stored nothing for 20 s. Explained and proven in the commit after it: the test left two fields within 21 ms, and Ignition held its answer to the second until the session did something else. 3 stalls in 355 that way, none in 592 with each field answered first. A test fault; the zips' contents do not change.
- At d0cc4fa, the last commit of `cloud/finish`: matrix 512 of 512, release build with all gates, release zips 491 of 491. From 02:00 UTC on 01/01/2027: the round across midnight. If it is clean, the candidate is pushed (`resume/assemble.sh` makes its `gate/`).

### Small faults for the next version

- KPI Overview at about 1600x1000: the hour labels under the bar chart touch each other.

## How gateways and suites run here

- Start Docker with `dockerd > /tmp/dockerd.log 2>&1 &`. The image is `inductiveautomation/ignition:8.3.10`, port 8091, one gateway at a time.
- `tests/run.sh standard dist install oee` runs suites on a fresh gateway; `KEEP=1` leaves it up, and `node tests/oee.js --only "text"` runs part of one against it. For Edge: `tests/run.sh edge dist`, with `LP_ONLY=OEE` or `KPI` for one project, then `LP_EDITION=edge LP_ONE=OEE` for single tests.
- The upgrade suites need the published v3.4.1 zips in `$LP_RELEASES/v3.4.1`.
- The build needs the author's workspace: the repo has to sit inside it as a real folder or a bind mount. Through a symbolic link the lint gate sees nothing.
- `resume/README.md` lists the helper scripts.

## Traps

- `package.sh` packs tracked files only, and `check_connections.py` stops a build quietly in a script that hides output. If a change does not show on the gateway, look at the build first.
- Do not change the tag definitions in `live-config`: every upgraded gateway would then report itself out of date.
- Read whole through its line, a tag's date is a number, not a date. Read the tag itself.
- A stopped test or break demo leaves its rates, shifts and dashboards behind, and the next run fails on them. Clear them, or use a fresh gateway.
- Tests that change a shared list have to be `serial`.
- A chart's container has `contain: size`; without it Line View grows without end at 1920x1080.
- Any new commit voids the suites' passes: the release build wants all six at the commit it builds.

# The candidate as it was reviewed, which is not a pass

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
