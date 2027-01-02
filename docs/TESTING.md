# Testing

Every action a user can take in either project has an automated test that drives the real page on a real, throwaway
Ignition gateway and reads the outcome where it lands: the tag, the database row (on Edge, the store's file), the
gateway's own files, or the page's own state. A toast or a pressed button proves nothing here.

The suites run in Docker, on the stock Ignition image, on port 8091 or the one in `LP_PORT`. They need Node with Playwright, `docker`, `zip`
and `unzip`. Nothing else has to exist, and nothing is left behind.

```
./package.sh                                   # builds the four zips in dist/
tests/run.sh standard dist                     # a gateway that has never seen the projects
tests/run.sh standard dist v3.4.1              # the published release, set up and used, then these zips over it
tests/run.sh edge dist                         # each Edge zip on an Edge gateway of its own
tests/run.sh standard dist install rollover    # a gateway whose midnight is twelve minutes away
tests/run.sh standard dist install stop        # the same, stopped just before midnight and started after it
LP_PORT=8092 tests/run.sh edge dist            # a second run beside one on port 8091; two fit a machine of 4 cores and 16 GB
LP_CLOCK=23 tests/run.sh standard dist         # a gateway, browser and tests whose clock starts between 23:00 and 23:59
```

`tests/run.sh` starts the gateway, installs the zips as the README says, runs the suites in order and removes the
gateway. `KEEP=1` leaves it up; `node tests/kpi.js --only Trending` then runs part of a suite against it.

| File | What it proves |
| ---- | -------------- |
| `tests/install.js` | Import, Setup and upgrade, from the zips; what the gateway holds and logs afterwards |
| `tests/setup.js` | The Settings buttons and every action of both WebDev routes |
| `tests/oee.js` | Every control on OEE's four pages and their popups |
| `tests/kpi.js` | Every control on KPI's pages, apart from the dashboard editor |
| `tests/dashboard.js` | The dashboards and their editor |
| `tests/screens.js` | Every page, popup and transcript at 1366x640 and 1920x1080: nothing scrolls, is cut off on any side, shows an error, or is in US units, dates or 12-hour time |
| `tests/rollover.js` | The scheduled scripts and the tag scripts that close an hour, a shift and a day |
| `tests/stop.js` | A gateway stopped in the middle of a shift, an hour and a day, and what their rows hold afterwards |

`tests/probe/` is a small WebDev project the tests install beside the demo, to read tags and rows. It is never part of
a release zip.

On Edge one gateway holds one project, so the suites run twice, once for each. A test with nothing to run on there
(Edge has no database) checks what Edge does instead.

Any test fails if the gateway answers one of the page's own requests with an error. Contrast, names and keyboard
access are checked by the accessibility gate of the release build, on every page in each of Ignition's six themes.

## Not covered here

These belong to Ignition's own components, and are the same in any project: the Power Chart's toolbar and pen editor,
column sorting and paging in tables, and the date picker's month and time controls. The tests use them where the demo
depends on them.

## Action inventory

In the Test column, the words after the path are the test's name. Where a row has no edition, the test runs on both.

| Action | Surface | Test | Suite |
| ------ | ------- | ---- | ----- |
| Import the zips into a gateway without them | Install | `tests/install.js` the zips install, and every file they hold is on the gateway | standard, edge |
| Import over an older release with Allow Overwrite, and Set up this gateway | Install | `tests/install.js` the older release is installed, set up and used; the zips install; the upgrade kept the notes, shifts, rates, dashboards and history | upgrade, edge-upgrade |
| Set up this gateway, on a bare gateway | Settings, both projects | `tests/install.js` Setup completes, and a page opened before it comes right on its own | standard, edge |
| Set up this gateway, beside a connection of the same name that is not SQLite | Settings, both projects | `tests/install.js` Setup stops at a connection of the same name that is not SQLite, and creates nothing | standard |
| Restart the gateway when Setup asks for it after an upgrade | Settings, both projects | `tests/install.js` Setup completes; Setup left no error in the log and no resource unsigned | upgrade, edge-upgrade |
| Set up this gateway, when something is missing | Settings, both projects | `tests/setup.js` Check names what is missing, and Set up this gateway puts it back | standard, edge |
| Set up this gateway, after changing shifts, rates and multipliers | Settings, OEE | `tests/setup.js` Set up this gateway, pressed again, leaves the shifts, rate and multiplier the user has set | standard, edge |
| Set up this gateway, while the tags are loading again | Settings, OEE | `tests/setup.js` OEE: Setup leaves the rates and shifts alone while the counters read nothing, as they do when the tags load again | standard, edge |
| Set up this gateway, after hours with it off | Settings, both projects | `tests/setup.js` OEE: Setup after hours with the gateway off fills the gap, and leaves every hour and shift recorded before it, the one in progress too; KPI: Setup after days with the gateway off fills the gap | standard, edge |
| Set up this gateway, when nothing is missing | Settings, both projects | `tests/screens.js` settings with the Check and Setup transcripts | standard, edge |
| Check | Settings, both projects | `tests/setup.js` Check names what is missing; Update tags puts back a definition | standard, edge |
| Update tags, then restart | Settings, both projects | `tests/setup.js` Update tags puts back a definition that is not this build's; Setup and Check, in both projects, ask for that restart until it is done; after that restart the gateway is ready and counts each unit once; on Edge, KPI: after that restart the gateway is ready | standard, edge |
| Re-seed history | KPI Settings | `tests/setup.js` Repair columns and Re-seed history do what their routes do | standard, edge |
| Repair columns | KPI Settings | `tests/setup.js` Repair columns and Re-seed history do what their routes do | standard, edge |
| Appearance: choose a theme | OEE Settings | `tests/oee.js` Settings: each theme repaints the session | standard, edge |
| Appearance: choose a theme | KPI Settings | `tests/kpi.js` Settings: each theme repaints the session | standard, edge |
| Header buttons: Overview, Line View, Production Summary, Settings | OEE, every page | `tests/oee.js` header: the button of each page; the current page stands out after going to one by its address and back by a button | standard, edge |
| Header icons of a narrow window, by click and by key | OEE, every page | `tests/oee.js` header: the four icons of a narrow window, by click and by key | standard, edge |
| Open a line from its card, by click and by key | OEE Overview | `tests/oee.js` Overview: a line card opens that line, by click and by key | standard, edge |
| Write the note; lock and unlock it | OEE Overview | `tests/oee.js` Overview: a note lands in its tag, and the pencil locks and unlocks it | standard, edge |
| Realtime, and its interval | OEE Overview | `tests/oee.js` Overview: the realtime interval changes what the cards count | standard, edge |
| Historical, and its period | OEE Overview | `tests/oee.js` Overview: Historical adds up the stored hours of the period or the dates picked | standard, edge |
| Pick the start and end dates | OEE Overview, Production Summary | `tests/oee.js` Overview and Production Summary: dates picked in the calendars set the range | standard, edge |
| Choose a line; Refresh the list | OEE Line View | `tests/oee.js` Line View: the line dropdown shows that line, and Refresh reloads the list | standard, edge |
| Realtime intervals and Historical | OEE Line View | `tests/oee.js` Line View: realtime intervals and history redraw the charts | standard, edge |
| Choose the period | OEE Production Summary | `tests/oee.js` Production Summary: each period sets the dates | standard, edge |
| Line Summary | OEE Production Summary | `tests/oee.js` Production Summary: Line Summary adds up the period for every line | standard, edge |
| Line, its interval, its line, and Refresh the list | OEE Production Summary | `tests/oee.js` Production Summary: Line shows the chosen line by hour, shift and day | standard, edge |
| Choose the line the settings are for; Refresh the list | OEE Settings | `tests/oee.js` Settings: the shift schedule popup writes the roster tags of the chosen line | standard, edge |
| Shift Schedule: turn a shift on or off, set its start and stop | OEE Settings popup | `tests/oee.js` Settings: the shift schedule popup writes the roster tags of the chosen line | standard, edge |
| Line Rates: set a rate on a line, by the minute and by the hour | OEE Settings popup | `tests/oee.js` Settings: rates can be added, changed, set on a line and deleted | standard, edge |
| Manage Rates: a rate with decimals beside whole ones | OEE Settings popup | `tests/oee.js` Settings: a rate with decimals, listed after a whole one (and before one), stays as typed when only its unit is changed; `tests/install.js` the upgrade kept the notes, shifts, rates, dashboards and history | standard, edge, upgrade, edge-upgrade |
| Read figures with decimals | OEE Line View, Production Summary | `tests/oee.js` Line View and Production Summary show figures with decimals, worked out by hand | standard, edge |
| Line Rates: outfeed and reject multipliers | OEE Settings popup | `tests/oee.js` Settings: the outfeed and reject multipliers write their tags | standard, edge |
| Manage Rates: add, change, cancel, delete, change your mind, and what is refused | OEE Settings popup | `tests/oee.js` Settings: rates can be added, changed, set on a line and deleted; what is typed as soon as the rate form opens is what is stored; a click on a rate just after another was deleted (and saved) changes only that one, and opens the form on the rate clicked | standard, edge |
| Project Settings: the target slider | OEE Settings popup | `tests/oee.js` Settings: the target slider decides which lines read as good | standard, edge |
| Project Settings: read the database and tag folder | OEE Settings popup | `tests/oee.js` Settings: the project settings show the database and the tag folder in use, to read only | standard, edge |
| Close a popup | OEE and KPI | `tests/oee.js` Settings: the shift schedule popup; `tests/kpi.js` the history popup of Daily Production fits the window and its close button works | standard, edge |
| Header buttons: Overview, Dashboard, Trending, Alarming, Settings | KPI, every page | `tests/kpi.js` header: the button of each page; the current page stands out after going to one by its address and back by a button | standard, edge |
| Header icons of a narrow window, by click and by key | KPI, every page | `tests/kpi.js` header: the five icons of a narrow window, by click and by key | standard, edge |
| Unlock, write and lock the note | KPI Overview | `tests/kpi.js` Overview: the pencil unlocks the note, and the note lands in its tag | standard, edge |
| Unlock, write and lock the note | KPI Dashboard | `tests/kpi.js` Dashboard: the pencil unlocks the note, and the note lands in its tag | standard, edge |
| Read the day of a tile | KPI Overview | `tests/kpi.js` Overview: every tile draws its day, from its first reading on | standard, edge |
| Open the history of a tile, by click and by key | KPI Overview | `tests/kpi.js` Overview: each tile opens its own history, by click and by key | standard, edge |
| Open the history of Daily Production | KPI Overview | `tests/kpi.js` Overview: the history popup of Daily Production fits the window and its close button works | standard, edge |
| Open the history of Daily Production | KPI Dashboard | `tests/kpi.js` Dashboard: the history popup of Daily Production fits the window and its close button works | standard, edge |
| Choose a line for the six values, and open the history of one | KPI Overview | `tests/kpi.js` Overview: the line dropdown changes the six values, and each opens its history | standard, edge |
| Open the history of an active power bar | KPI Overview | `tests/kpi.js` Overview: an active power bar opens the history of its line | standard, edge |
| Open the history of an active power bar | KPI Dashboard | `tests/kpi.js` Dashboard: an active power bar opens the history of its line | standard, edge |
| Hourly trend: aggregation, and open it | KPI Overview | `tests/kpi.js` Overview: the trend changes its aggregation without opening, and opens on a click | standard, edge |
| Hourly trend: aggregation, and open it | KPI Dashboard | `tests/kpi.js` Dashboard: the trend changes its aggregation without opening, and opens on a click | standard, edge |
| Bar chart: Realtime, Historical, period, interval, aggregation, dates, and open it | KPI Overview | `tests/kpi.js` Overview: the bar chart follows its period, interval, aggregation and dates | standard, edge |
| Bar chart: Realtime, Historical, period, interval, aggregation, dates, and open it | KPI Dashboard | `tests/kpi.js` Dashboard: the bar chart follows its period, interval, aggregation and dates | standard, edge |
| Open the history of an indicator, gauge, value or sparkline | KPI Dashboard | `tests/kpi.js` Dashboard: an indicator, a gauge, a value and a sparkline open the history of their tag | standard, edge |
| Browse tags and add one as a pen | KPI Trending | `tests/kpi.js` Trending: both pens have data, and a tag from the browser becomes a pen | standard, edge |
| Acknowledge, shelve and unshelve an alarm; remove the filters | KPI Alarming | `tests/kpi.js` Alarming: an alarm can be filtered, acknowledged and shelved | standard, edge |
| Choose a dashboard; open one by its address | KPI Dashboard | `tests/dashboard.js` the dropdown opens a dashboard at its own address, and the address opens it directly | standard, edge |
| Add a dashboard: name, address, icon, grid, cell size, rows, columns, gutters | KPI dashboard editor | `tests/dashboard.js` add: every detail, a widget with its parameters, save | standard, edge |
| Add a widget; set its name, text, dropdown, history tag and live tag | KPI dashboard editor | `tests/dashboard.js` add: every detail; edit: move, resize, reconfigure and delete a widget | standard, edge |
| Move, resize and delete a widget; Save; Cancel | KPI dashboard editor | `tests/dashboard.js` edit: move, resize, reconfigure and delete a widget; Cancel keeps nothing | standard, edge |
| Edit Details: Done, Cancel, and what is refused | KPI dashboard editor | `tests/dashboard.js` details: Cancel puts the settings back, and a missing name, a missing or a taken address is refused | standard, edge |
| Delete a dashboard: No and Yes | KPI dashboard editor | `tests/dashboard.js` delete: No keeps the dashboard, Yes removes it with its widgets | standard, edge |
| Icon picker: search, choose, and page through | KPI dashboard editor | `tests/dashboard.js` the icon picker pages forward, back, to the end and to the start; add: every detail | standard, edge |
| Refresh the dashboards | KPI Dashboard | `tests/dashboard.js` add: every detail, a widget with its parameters, save, and Refresh shows a change made elsewhere | standard, edge |
| Initiate Dashboard, where there is none to show | KPI Dashboard | `tests/dashboard.js` with no dashboard to show, Initiate Dashboard loads the list again | standard, edge |
| Export PDS | KPI TagSetup view, opened in the Designer | `tests/kpi.js` TagSetup: Export PDS downloads the simulator programme, and Point OPC to PDS repairs an item path | standard, edge |
| Point OPC to PDS | KPI TagSetup view, opened in the Designer | `tests/kpi.js` TagSetup: Export PDS downloads the simulator programme, and Point OPC to PDS repairs an item path | standard, edge |
| Read any page or popup on a laptop and on a wall screen | OEE and KPI | `tests/screens.js` every page and popup at 1366x640 and 1920x1080; the page itself never scrolls at the sizes between | standard, edge |
| Call either route without signing in | WebDev `lp_init`, `kpi_init` | `tests/setup.js` every action refuses a caller who has not signed in | standard, edge |
| `check`, `setup` | WebDev `lp_init`, `kpi_init` | `tests/setup.js` check and setup find everything in place and change nothing | standard, edge |
| `status`, `stats`, `intervals`, `diag` | WebDev `lp_init` | `tests/setup.js` status, stats, intervals and diag read what the tags and tables hold | standard, edge |
| `parity` | WebDev `lp_init` | `tests/setup.js` parity finds the file store and the database in agreement | standard, edge |
| `setupShifts` | WebDev `lp_init` | `tests/setup.js` setupShifts puts a changed roster back, and only what changed | standard, edge |
| `resetDemoTags`, `initDemoTags` | WebDev `lp_init` | `tests/setup.js` resetDemoTags zeroes the run times, and initDemoTags fills in the day so far | standard, edge |
| A shift switched off and on twice within a minute | Shift Schedule, tag event and scheduled scripts | `tests/setup.js` a shift switched off and on twice within a minute, by its tag and in Settings, has one open row again | standard, edge |
| Kill an Edge gateway while it writes a day's record | The file store | `tests/setup.js` a day file is replaced whole, so a gateway killed in the middle of a write keeps it | edge |
| `heal` | WebDev `lp_init` | `tests/setup.js` heal restarts an interval whose anchor is wrong, and leaves a healthy one; heal opens the row of an hour that has none, and opens that of a shift in progress again | standard, edge |
| `initTables`, `seedHistory` | WebDev `lp_init` | `tests/setup.js` initTables leaves existing tables alone; seedHistory replaces the history | standard, edge |
| `status`, `initDashboard` | WebDev `kpi_init` | `tests/setup.js` status and initDashboard find the dashboards already there | standard, edge |
| `backfill` | WebDev `kpi_init` | `tests/setup.js` backfill leaves seeded history alone, and with force writes it again | standard, edge |
| Set up this gateway, or Re-seed history, on the first days of a month | KPI | `tests/setup.js` KPI: on the first days of a month, history is seeded for the days before it as well | standard |
| A chart after its history is seeded or re-seeded | KPI, every chart | `tests/setup.js` a chart draws what the history holds now, not what it held a minute ago | standard |
| `repairBackfill` | WebDev `kpi_init` | `tests/setup.js` repairBackfill moves misfiled samples to their column | standard, edge |
| A config scan of the gateway | Gateway | `tests/setup.js` a config scan disturbs nothing: no tag restarts and no script fails | standard, edge |
| Demo Self Heal, every minute: a wrong anchor | Gateway scheduled script | `tests/rollover.js` every minute: the self-heal puts a wrong anchor right | rollover, edge-rollover |
| Demo Self Heal, every minute: the hour and shift in progress | Gateway scheduled script | `tests/stop.js` the shift and the hour the gateway came back in have rows of their own within a minute | stop, edge-stop |
| Stop the gateway in the middle of a shift, and start it in a later one | Gateway | `tests/stop.js` back after the end of the shift, its row is closed at the last moment it was counted, with its own figures; the next shift of the same name has its own row, and leaves the one that was cut off | stop, edge-stop |
| Stop or kill the gateway and start it in the same shift, hour and day | Gateway | `tests/stop.js` a stop and a kill in the middle of a shift, an hour and a day: each goes on, with nothing made up for the time off; Production Summary shows the shift, the hour and the day that went on | stop, edge-stop |
| Scheduled Script, the purge at midnight | Gateway scheduled script | `tests/rollover.js` midnight purges rows older than 335 days and keeps the rest | rollover, edge-rollover |
| A shift changes | Tag event script | `tests/rollover.js` a shift change closes the row of the old shift and opens one for the new, on every line | rollover, edge-rollover |
| Read live hours beside seeded ones | OEE, every page | `tests/rollover.js` the pages can read the live hours beside the seeded ones | rollover, edge-rollover |
| An hour and a day end | Tag event script | `tests/rollover.js` midnight closes the last hour with its production, opens the first, and starts the day again | rollover, edge-rollover |

## Suites

| Suite | Command |
| ----- | ------- |
| standard | `tests/run.sh standard dist` |
| upgrade | `tests/run.sh standard dist v3.4.1` |
| edge | `tests/run.sh edge dist` |
| edge-upgrade | `tests/run.sh edge dist v3.4.1` |
| rollover | `tests/run.sh standard dist install rollover` |
| edge-rollover | `LP_ONLY=OEE tests/run.sh edge dist install rollover` |
| stop | `tests/run.sh standard dist install stop` |
| edge-stop | `LP_ONLY=OEE tests/run.sh edge dist install stop` |
