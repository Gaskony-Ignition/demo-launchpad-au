REVIEW: FAIL 0723db3

# Review of release candidate 3.5.0

30/12/2026. Not ready to release as it stands. Three things stop it, all small to fix: an upgrade (or any second press of Setup) undoes shift times the user has set, one page is cut off at 1366x640, and the light theme fails the accessibility gate while the README says every screen passes. All other actions I drove worked on the standard and Edge gateways.

None of the three is new code in this candidate. The Setup step and the button colours are the same in v3.4.1, and the cut-off control row was not touched by the diff. They block because the README, the Setup card or `gate/GATE.md` says the opposite.

Everything ran on stock Ignition 8.3.10 containers with the release zips from `gate/zips`. Paths starting `views/` are under `final/<project>/com.inductiveautomation.perspective/`.

## Blocking

### 1. Setup resets the user's shift schedule, and says nothing

- **Where:** `final/OEE/ignition/script-python/launchpad/oee/code.py:822` (`setupShifts`), called on every run from `launchpad/setup/code.py:976`.
- **Seen:** on v3.4.1 I set shift 2 of Line 4 to start at 06:30 and shift 1 to stop at 06:30. After importing 3.5.0 both were still there. After pressing **Set up this gateway**, which the README tells every upgrader to do, shift 2 started at 06:00 again. The transcript says only `[ok] writing the shift roster - 2 tags written`. Same on Edge.
- **Why it blocks:** the Settings page has a Shift Schedule popup for exactly this data. The Setup card says "Safe to press twice: it only creates what is missing", and `README.md:67` says the same. A shift switched off by the user is switched on again too: the code writes `ShiftEnabled` the same way.
- **Fix:** in Setup, write the roster only when a line has none (no shift enabled, or empty times). Keep the `setupShifts` route as the deliberate reset. Add an edited shift to the upgrade test. If it stays as it is, say so on the card, in the README and in the release notes.

### 2. Production Summary > Line is cut off at 1366x640

- **Where:** `views/Launchpad/Oee/Views/ProductionSummary/view.json:1130` (the `LineSelection` embed) and `views/Launchpad/Oee/EmbeddedViews/LineSelection/view.json:99`.
- **Seen:** press **Line** in a 1366x640 window. The Refresh button is squashed and reads "efres", the word "Line" is half under its dropdown, and the "Performance" column heading loses its last letter (also on Line Summary). Dark and light themes, standard and Edge. At 1920x1080 it is fine.
- **Why the suite passes it:** `tests/screens.js:33` compares only the top and bottom of text with its box, never left and right, and leaves out everything inside a table.
- **Fix:** let that row wrap or shrink the dropdowns at this width, widen the column, and add the left and right comparison to the test.

### 3. The light theme fails the accessibility gate

- **Where:** `stylesheet/stylesheet.css:143` (OEE) and `:130` (KPI); the ink is `--oee-highlight-ink` at `:73` and `--kpi-highlight-ink` at `:65`.
- **Seen:** the shared accessibility check with the repo's own exceptions gives 0 findings on 9 pages in `dark-cool`, and 104 in `light` (OEE 46, KPI 58), all colour contrast. The examples I read are button text, `#14181a` on `#0c7bb3`, 3.82:1 where 4.5:1 is needed; that includes the header on every page.
- **Why it blocks:** `README.md:48` says "Every screen meets WCAG 2.1 AA", and Light is one of the six themes the Settings page offers. The writer's gate ran the dark theme only.
- **Fix:** use a light ink on the light themes' highlight, and run the gate in both themes; or limit the README's claim to the default theme.

## Not blocking

**Product**

1. **You cannot see which page or mode is selected.** Every header button, and both of Realtime/Historical and Line Summary/Line, is the same blue. `stylesheet.css:143` paints all primary buttons with `!important`, over the "unselected" style. Same on a live v3.4.1 gateway. The new README screenshots show it. The header tests check only the class name, so they pass. Fix: leave the unselected style out of that rule.
2. **Manage Rates accepts a blank name** and lists a row with no name (`launchpad/views/code.py:600`, `ratesSave`).
3. **Manage Rates and a name already used:** the standard gateway stores nothing and shows no message. Edge stores a second rate with the same name; the change and delete code matches on the name alone, so it acts on both. Fix 2 and 3 together: refuse with a message.
4. **Label in the rate form:** it says "Ideal number of units per minute" while `/hour` is chosen, and `/hour` is the default for a new rate (`Rates/view.json:645`).
5. **Line View, Historical:** the time axis follows the Realtime interval, which is hidden in that mode. With Day chosen earlier, yesterday's hourly chart shows "29/12" at every tick (`LineView/view.json:815, 920, 1199, 1306`).
6. **KPI Dashboard 2 at 1920x1080:** the time labels under the first two charts are cut in half. At 1366x640 the last label is cut ("09:"). The screen test leaves out chart text.
7. **Line View, Line OEE bar:** the "Q" label is cut when its segment is narrow.
8. **KPI Trending on Edge:** one background request returns an empty HTTP 500, so there is one console error on each load. The page is right: tags, both pens and values are there. Not seen on standard. I did not find the cause or check whether v3.4.1 does it.
9. **The restart request is shown once.** It is in the transcript of whichever project's Setup is pressed first. The second project does not repeat it, and Check says everything is in place.

**Tests**

10. **`Line View: realtime intervals and history redraw the charts` fails from about 23:00 to 01:00 on the gateway's clock** (`tests/oee.js:156`). The last 24 hours then fall on one date and the chart prints one date, not two. It failed in all eight suite runs that include it and in three extra runs up to 00:38, then passed three times out of three from 01:06.
11. **`heal restarts an interval whose anchor is wrong` fails just after midnight** (`tests/setup.js:91`). The product leaves an interval alone for its first 120 seconds, on purpose (`launchpad/oee/code.py:910`). Failed once, at 00:01.
12. **`rates can be added, changed, set on a line and deleted` failed once** (upgrade, round 2): the unit was stored as the form's default "units", not the "cartons" typed. **Cause not found.** It did not happen in 19 tries of my own or in the test's other passes, 13 in all. Worth a look: a typed value may be lost when the form is filled very quickly.
13. **The upgrade test claims more than it checks** (`tests/install.js:169`). On Edge it checks only the note, not rates or dashboards. It checks history on neither edition, nor the shift schedule. My own run covered these.
14. **Set is never tested with an hourly rate.** I made it divide by 6 instead of 60 and the test still passed. The product is right: 600 an hour set 10 a minute.
15. **The alarm test accepts US dates** (`tests/kpi.js:212`): two digits, two digits, year matches either order. `tests/screens.js` does catch it, but only when the day is 13 or later.

**Documents**

16. **Actions missing from the 75 in `docs/TESTING.md`:** Refresh on Production Summary and on Settings; and on the KPI Dashboard page: writing the note, the bar chart's controls, the trend's aggregation, and opening history from Daily Production, a power bar, the trend and the bar chart. I drove the note and every widget that opens a history: they work.
17. `GATE.md` says "nothing cut off" at both sizes; see 2 and 6.

## Upgrade from v3.4.1: what a user sees

| Moment | Standard | Edge |
| ------ | -------- | ---- |
| Zips imported, Setup not pressed | Every page opens with its values. All data there. The log fills: 14,662 "Error processing tag value change" lines in about a minute | Every page opens. All data there. OEE logs a few warnings, KPI none |
| Setup pressed | Finishes in 3 s with SETUP COMPLETE, then "RESTART THE GATEWAY ONCE to finish: its tags were set up by an older release, whose tag scripts keep running twice until you do." | The same |
| Before the restart | Pages are right and lines count at a normal rate. The log keeps filling (10,291 lines) | Nothing in the log |
| After the restart | 1 warning in the log. Everything in place | No errors |

Kept throughout: both notes, my rate, the line's rate and rate name, the outfeed multiplier, an added dashboard with its spacing, all widgets, and OEE and KPI history (row counts and totals the same; on standard, a marked hour too). Lost: the shift times (blocking 1).

The two release-note points the writer lists are right: one restart after the upgrade, and Allow Overwrite puts Project Properties back to stock. Add the shift schedule if it is not fixed. Worth adding: v3.4.1's `lp_init` route answered HTTP 500 "No user source for project" on a standard gateway, and works now.

## Zips

- `SHA256SUMS` matches all four. Names, titles and descriptions carry v3.5.0.
- I rebuilt all four from 3ac10f0 with the repo's own steps from `package.sh`. Of 177 files (OEE) and 236 (KPI), all are byte for byte the same but `project.json`, which differs by one newline at the end.
- `global-props` is the same file in all four: identity provider `default`, no default database. Both stylesheets declare `html { color-scheme: dark; }`. The WebDev routes require sign-in.

## What I ran

Two rounds, all on the release zips, each suite on a new gateway.

| Suite | Round 1 | Round 2 | Failures |
| ----- | ------- | ------- | -------- |
| standard | 106 of 107 | 106 of 107 | 10 |
| upgrade | 107 of 108 | 105 of 108 | 10; round 2 also 11 and 12 |
| edge | 108 of 109 | 108 of 109 | 10 |
| edge-upgrade | 112 of 113 | 112 of 113 | 10 |
| rollover | 11 of 11 | 11 of 11 | none |
| edge-rollover | 10 of 10 | 10 of 10 | none |

The numbers in the last column are the findings above. The writer's counts are believable: those runs were outside 23:00 to 01:00.

| Check | Result |
| ----- | ------ |
| `oee` suite, six more times on standard | 20 of 21 three times before 01:00, 21 of 21 three times after |
| My own page sweep: 23 views, two sizes, dark and light, on standard; dark 1366x640 and light 1920x1080 on Edge | No page scroll. Inner scroll bars only in data tables. Cut-offs: 2, 6 and 7. Console errors: 8 |
| My own actions, each read back from the tag, table or file | 15 on OEE and 11 on KPI, on both editions. All worked but for 2 and 3. Impossible shift times (hour 27, minute 75) are refused |
| Fresh install | Standard: OEE 10 s, KPI 68 s. Edge OEE: 60 s |
| Breaks | 15 made, 14 caught, 1 missed (14). One of the 14 was caught by another suite than the test named for it (15) |
| Lint gate | Pass: 0 new, 0 in the baseline, 44 excepted |
| `check_resources`, `check_columns`, `kpi_seed`, `check_connections` | Pass |
| Accessibility gate | Dark: 0 findings. Light: 104 |
| Passwords, tokens, hosts, private repo names | None in the diff, the gate folder or the zips. `admin`/`password` is the throwaway test gateway's login |

Breaks caught: note binding one way; day total averaged; minutes dropped from a shift time; Check blind to an old tag definition; roster reset does nothing; Last 30 Days a day short; taken dashboard address accepted; widget settings left after a delete; history path wrong; row gutter saved as column gutter; Overview tiles in one column; purge at 300 days; live hour row filed 20 minutes out; US dates in the alarm table.

**Diff:** within scope. No test is skipped or retried, and I found no wait lengthened to get a pass. No test only reads back what it wrote itself. In the rollover suite, "the self-heal puts a wrong anchor right" passes in 0.0 s if the step before it, which plants the wrong anchor, has failed.

## Not run, and why

- **`package.sh` itself:** it needs a shared build script that is not in this repo or in the two shared repos I could reach. I rebuilt by hand instead.
- **The README gate:** I did not have it either. By hand: every link and file path resolves, and all seven screenshots are newer than v3.4.1. Five OEE views changed after the screenshots were taken; the changes are small.
- **The suites on a separate build of the commit:** the contents are the same as the release zips.
- **Two harness changes:** one copy of the test bed used another container name and port, so two gateways could run at once. Nothing else in the tests was altered.
- **The other four themes, 8.3 versions other than 8.3.10, and the Designer.**

Every container I started has been removed.
