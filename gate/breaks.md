# Breaks

Each new or changed test, shown to fail when the thing it checks is broken. The break was put into the installed
project on a throwaway gateway (or into the zips, for the install and rollover suites), the test run, and the good
files put back.

## tests/install.js

**Setup writes the stock roster on every line, over an upgrade**

```
FAIL  the upgrade kept the notes, shifts, rates, dashboards and history, and brought the stock project properties
      the user's settings after the upgrade, Setup and the restart: got {"Line 4/Schedule/2/StartTime":600,"Line 4/Schedule/1/StopTime":600,"Line 5/Schedule/3/ShiftEnabled":true,"Line 6/Schedule/1/ShiftEnabled":true,"Line 6/Schedule/2/Shift
```

**Setup seeds the OEE history again, over an upgrade**

```
FAIL  the upgrade kept the notes, shifts, rates, dashboards and history, and brought the stock project properties
      yesterday's hours, shifts and samples, and their production: got {"hour":[168,134249],"shift":[21,106813],"samples":1}, want {"hour":[168,135238],"shift":[21,111962],"samples":1}
```

**KPI samples older than 23 hours are lost in an upgrade**

```
FAIL  the upgrade kept the notes, shifts, rates, dashboards and history, and brought the stock project properties
      yesterday's hours, shifts and samples, and their production: got {"hour":[168,134558],"shift":[21,107767],"samples":97}, want {"hour":[168,134558],"shift":[21,107767],"samples":96}
```

**An undeclared file in a view folder; no signing; the hourly chart no longer looks for its tag again**

```
FAIL  the zips install, and every file they hold is on the gateway
      OEE: files missing or different: got ["./com.inductiveautomation.perspective/views/Launchpad/Oee/Views/Overview/notes.txt"], want []
FAIL  Setup completes, and a page opened before it comes right on its own
      KPI/ with values, in the session opened before Setup: still {"nulls":0,"undrawn":false,"flat":true,"overlays":1,"line":true}
FAIL  Setup left no error in the log and no resource unsigned
      21941 log lines: got ["jvm 1    | 2026/12/29 10:32:36 | I [t.m.provider                  ] [10:32:36.894]: Shutting down tag provider 'launchpad' provider=launchpad","jvm 1    | 2026/12/29 10:32:37 | E [t.e.core                      ]
```

**Any connection of the project's name is taken for its own**

```
FAIL  Setup stops at a connection of the same name that is not SQLite, and creates nothing
      OEE: [ok] checking the installed resources are signed - already signed
FAIL  Setup completes, and a page opened before it comes right on its own
      OEE/line-view shows nothing yet
```

**Another global-props in the KPI zip; Setup does not ask for the restart**

```
FAIL  Setup completes, and a page opened before it comes right on its own
      Setup asks for a gateway restart: got false, want true
FAIL  Setup left no error in the log and no resource unsigned
      26861 log lines: got ["jvm 1    | 2026/12/29 10:36:53 | I [t.m.provider                  ] [10:36:53.877]: Shutting down tag provider 'launchpad' provider=launchpad","jvm 1    | 2026/12/29 10:36:54 | E [t.e.core                      ]
FAIL  the upgrade kept the notes, rates and dashboards, and brought the stock project properties
      KPI global-props: got "bd434a52a790aa5f4e6c44da08f29ceb", want "09d72c9db67fa5bcc763dab27816d0c8"
```

## tests/setup.js

**The route is open to anybody**

```
FAIL  OEE route: every action refuses a caller who has not signed in
      status with no credentials: got 200, want 401
```

**The route is open to anybody**

```
FAIL  KPI route: every action refuses a caller who has not signed in
      status with no credentials: got 200, want 401
```

**Diag looks for history in the OEE database**

```
FAIL  OEE route: status, stats, intervals and diag read what the tags and tables hold
      OEE diag: 200 {"action":"diag","error":"Traceback (most recent call last):\n  File \"<<OEE/lp_init:doGet>>\", line 80, in doGet\n  File \"<<OEE/lp_init:doGet>>\", line 132, in _diag\n  File \"<<OEE/lp_init:doGet>>\", line 179, in _his
```

**The query and the file store add rejects differently**

```
FAIL  OEE route: parity finds the file store and the database in agreement
      OEE parity: 200 {"parity":{"window":{"tagFolder":"[Launchpad]OEE/Demo","note":"ends at the top of the hour - the hour in progress is still being written","hours":720,"line":"(all)","endsAt":"2026-12-29 09:00:00"},"ok":false,"comparabl
```

**The roster is written an hour out**

```
FAIL  OEE route: setupShifts puts a changed roster back, and only what changed
      tags written: got 0, want 1
```

**The day so far is half filled in**

```
FAIL  OEE route: resetDemoTags zeroes the run times, and initDemoTags fills in the day so far
      run seconds 17921 of a day 35820 s old
```

**The self-heal does not see an anchor above the counter**

```
FAIL  OEE route: heal restarts an interval whose anchor is wrong, and leaves a healthy one
      what it healed: {"healed":0,"detail":[]}
```

**The old hours are not removed before seeding**

```
FAIL  OEE route: initTables leaves existing tables alone; seedHistory replaces the history
      probe {"update":"INSERT INTO ex_launchpad_oee_hour (line_name, tag_folder, hour_timestamp) VALUES ('Old line', 'x', 1)","db":": Traceback (most recent call last):
      Exception: java.lang.Exception: Error executing system.db.runPrepUpdate(INSERT INTO ex_launchpad_oee_hour (line_name, tag_folder, hour_timestamp) VALUES ('Old line', 'x', 1), [], OEE, , false, false)
```

**A seeded tag is not recognised, and is seeded twice**

```
FAIL  KPI route: backfill leaves seeded history alone, and with force writes it again
      fetch failed
```

**The repair looks at no tag**

```
FAIL  KPI route: repairBackfill moves misfiled samples to their column
      rows repaired
```

**The repair looks at no tag**

```
FAIL  KPI Settings: Repair columns and Re-seed history do what their routes do
      samples still misfiled: got 225, want 0
```

**Check calls a roster that is off ready**

```
FAIL  OEE Settings: Check names what is missing, and Set up this gateway puts it back
      locator.waitFor: Timeout 20000ms exceeded.
```

**Update tags installs nothing**

```
FAIL  OEE Settings: Update tags puts back a definition that is not this build's
      the shipped definition is back
```

**The tables are not recognised**

```
FAIL  KPI route: check and setup find everything in place and change nothing
      check: {"tagDefinitions":{"count":8,"files":["tag-definition/launchpad/KPI/Lines/Line2/tags.json","tag-definition/launchpad/KPI/tags.json","tag-definition/launchpad/KPI/Lines/Line3/tags.json","tag-definition/launchpad/KPI/Lines/Line1/
```

**The tables are not recognised**

```
FAIL  KPI route: status and initDashboard find the dashboards already there
      tables: got 0, want 6
```

**Update tags installs nothing**

```
FAIL  KPI Settings: Update tags puts back a definition that is not this build's
      locator.waitFor: Timeout 20000ms exceeded.
```

**The tags are not recognised**

```
FAIL  OEE route: check and setup find everything in place and change nothing
      check: {"tagProvider":{"name":"launchpad","ok":true},"database":{"name":"OEE","ok":true},"tables":{"ok":true},"tagDefinitions":{"count":1,"files":["tag-type-definition/launchpad/OEE/udts.json"],"state":"1 tag file(s) are older than th
```

**The chart reads the value cache**

```
FAIL  KPI: a chart draws what the history holds now, not what it held a minute ago
      the day is still drawn after its history has gone
```

**Every line counts three times too fast**

```
FAIL  OEE: after that restart the gateway is ready and counts each unit once
      40.3 units a minute from each line
```

**Setup writes the roster on every line**

```
FAIL  OEE Settings: Set up this gateway, pressed again, leaves the shifts, rate and multiplier the user has set
      locator.waitFor: Timeout 20000ms exceeded.
```

**Setup seeds the history again after hours with the gateway off, and deletes the samples of KPI**

```
FAIL  OEE: Setup after hours with the gateway off fills the gap, and leaves every hour and shift recorded before it
      hour rows lost: got ["Line 1 1796083200000 829","Line 1 1796086800000 817","Line 1 1796090400000 798"], want []
FAIL  KPI: Setup after days with the gateway off fills the gap, and leaves every sample recorded before it
      samples from before, and the air pressure they add up to: got [4320,44278.8827191653], want [4380,56739.25]
```

**The same on Edge**

```
FAIL  OEE: Setup after hours with the gateway off fills the gap, and leaves every hour and shift recorded before it
      hour rows lost: got ["Line 1 1796083200000 826","Line 1 1796086800000 808","Line 1 1796090400000 797"], want []
```

**Setup judges by the counters whether the demo was ever started**

```
FAIL  OEE: Setup leaves the rates and shifts alone while the counters read nothing, as they do when the tags load again
      the user's settings after Setup: got {"Line 4/Schedule/2/StartTime":630,"Line 4/Schedule/1/StopTime":630,"Line 5/Schedule/3/ShiftEnabled":false,"Line 6/Schedule/1/ShiftEnabled":false,"Line 6/Schedule/2/ShiftEnabled":false,"Line 6/Sche
```

**The restart is asked for once, not until it is done**

```
FAIL  OEE Settings: Update tags puts back a definition that is not this build's
      locator.waitFor: Timeout 20000ms exceeded.
```

**The restart is asked for once: the next Setup and Check**

```
FAIL  Setup and Check, in both projects, ask for that restart until it is done
      locator.waitFor: Timeout 20000ms exceeded.
```

**Seeded history of the month before has nowhere to go (on a clock at 00:xx on the 1st)**

```
FAIL  OEE route: status, stats, intervals and diag read what the tags and tables hold
      history of three KPI tags: [["kpi/airpressure","4","1798722605347","1798724403386"],["kpi/dailyproduction","4","1798722605347","1798724393089"],["kpi/dailyproductionexpected","3","1798722605347","1798724403092"]]
FAIL  KPI route: backfill leaves seeded history alone, and with force writes it again
      Setup seeded 0 samples of the air pressure older than an hour
FAIL  KPI: on the first days of a month, history is seeded for the days before it as well
      samples with nowhere to go: {"partitions":["sqlt_data_1_2027_01"],"tagsSeeded":60,"tagsSkippedPaths":["kpi/notepad"],"action":"backfill","tagsSkipped":1,"rows":5760,"ok":true,"gateway":"Ignition-45492b9284ca","tags":61,"samplesOutside
FAIL  KPI route: repairBackfill moves misfiled samples to their column
      2 samples misfiled
FAIL  KPI Settings: Repair columns and Re-seed history do what their routes do
      2 samples misfiled
```

**A seeded tag stays as young as the install**

```
FAIL  KPI: on the first days of a month, history is seeded for the days before it as well
      0 samples from before the month, want 91
```

**The Edge store loses yesterday when it is seeded**

```
FAIL  OEE route: initTables leaves existing tables alone; seedHistory replaces the history
      Command failed: docker exec launchpad-install-test cat /usr/local/bin/ignition/data/launchpad-oee/hour/2026-12-30.json
      cat: /usr/local/bin/ignition/data/launchpad-oee/hour/2026-12-30.json: No such file or directory
```

**The tag provider's signature removed**

```
FAIL  OEE: a config scan disturbs nothing: no tag restarts and no script fails
      log lines: got ["jvm 1    | 2026/12/29 10:25:33 | I [t.m.provider                  ] [10:25:33.072]: Shutting down tag provider 'launchpad' provider=launchpad"], want []
```

## tests/oee.js

**The note is not written to its tag**

```
FAIL  Overview: a note lands in its tag, and the pencil locks and unlocks it
      the tag: still "write notes here to save them to a tag.", want "Belt changed 1798537161535"
```

**A line card always opens Line 1**

```
FAIL  Overview: a line card opens that line, by click and by key
      the selected line: still "Line 1", want "Line 3"
```

**Every header control opens the wrong page**

```
FAIL  header: Overview button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Line View button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Production Summary button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Settings button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: the four icons of a narrow window, by click and by key
      the page the icon opens: still "/data/perspective/client/OEE/"
```

**The interval, period and dates chosen are not used**

```
FAIL  Overview: Historical adds up the stored hours of the period or the dates picked
      yesterday: still 18
```

**The interval, period and dates chosen are not used**

```
FAIL  Overview and Production Summary: dates picked in the calendars set the range
      Overview: units of the three days: still 18
```

**The interval, period and dates chosen are not used**

```
FAIL  Line View: realtime intervals and history redraw the charts
      shifts across a week: still 22
```

**The line chosen is not used**

```
FAIL  Line View: the line dropdown shows that line, and Refresh reloads the list
      the best hour of Line 4: still false, want true
```

**The summary shows the best hour, not the total**

```
FAIL  Production Summary: Line Summary adds up the period for every line
      Line 1 production: still false, want true
```

**A day shows its best hour, not its total**

```
FAIL  Production Summary: Line shows the chosen line by hour, shift and day
      the day: still false, want true
```

**The roster popup edits another line than its title names**

```
FAIL  Settings: the shift schedule popup writes the roster tags of the chosen line
      shift 3 off: still true, want false
```

**The target slider changes nothing**

```
FAIL  Settings: the target slider decides which lines read as good
      the target beside it, from the session: still "45%", want "100%"
```

**A multiplier is not written to its tag**

```
FAIL  Settings: the outfeed and reject multipliers write their tags
      OutfeedFactor: still 1, want 2
```

**Set does not write the rate to the line**

```
FAIL  Settings: rates can be added, changed, set on a line and deleted
      the line running at the rate: still [15,"Default"], want [20,"Fast"]
```

**The popup names another database**

```
FAIL  Settings: the project settings show the database and the tag folder in use, to read only
      the database: still "Examples", want "OEE"
```

**The theme chosen is not used**

```
FAIL  Settings: each theme repaints the session
      the Light stylesheet: still "rgb(33, 39, 42)dark-cool.css"
```

**The interval chosen is not used**

```
FAIL  Overview: the realtime interval changes what the cards count
      units produced this shift: still false, want true
```

**Last week starts a day late**

```
FAIL  Production Summary: each period sets the dates
      Last Week: the dates: still ["21/12/2026","26/12/2026"], want ["20/12/2026","26/12/2026"]
```

**A blank name and a used name are accepted**

```
FAIL  Settings: rates can be added, changed, set on a line and deleted
      locator.waitFor: Timeout 20000ms exceeded.
```

**Every button is painted as the chosen one**

```
FAIL  Overview: Historical adds up the stored hours of the period or the dates picked
      Realtime stands out: still ["Realtime","Historical"], want ["Realtime"]
```

**Every button is painted as the chosen one**

```
FAIL  Production Summary: Line shows the chosen line by hour, shift and day
      Line Summary stands out: still ["Line Summary","Line"], want ["Line Summary"]
```

**Every button is painted as the chosen one**

```
FAIL  header: Line View button
      Line View stands out as the current page: still ["Overview","Line View","Production Summary","Settings"], want ["Line View"]
```

**The axis of the past follows the hidden Realtime interval**

```
FAIL  Line View: realtime intervals and history redraw the charts
      hours on the axis of one day, though Realtime was left on Day: still ["29/12","29/12","29/12","29/12","29/12","29/12","29/12","29/12"]
```

**Yes deletes another rate than the question names**

```
FAIL  Settings: what is typed as soon as the rate form opens is what is stored
      Quick 1 gone, and only that: still ["Quick 1","Quick 2","Quick 4","default"], want ["Quick 2","Quick 3","Quick 4","default"]
```

**Top Production reads what was made without the cast**

```
FAIL  Line View and Production Summary show figures with decimals, worked out by hand
      Top Production: three hours of 90.58 against 100 after the four of 899 against 900: still [4,0], want [4,3]
```

**Line View reads the target rate in the type of the first row: 61 for a target of 100**

```
FAIL  Line View and Production Summary show figures with decimals, worked out by hand
      the target line and the line of what was made, at the end of the day: still [91,61]
```

**The queries read numbers in the type of their first row**

```
FAIL  Settings: a rate with decimals, listed after a whole one, stays as typed when only its unit is changed
      both in the list as typed: still ["100","7"], want ["100","7.5"]
FAIL  Settings: a rate with decimals, listed before a whole one, stays as typed when only its unit is changed
      locator.click: Timeout 20000ms exceeded.
FAIL  Line View and Production Summary show figures with decimals, worked out by hand
      the summary of line 6: made and rejected: still ["5,407","54"], want ["5,408","55"]
```

**Top Production gets its figures as text**

```
FAIL  Line View and Production Summary show figures with decimals, worked out by hand
      Top Production: three hours of 90.58 against 100 after the four of 899 against 900: still [0,0], want [4,3]
```

**The header waits for a message from the page**

```
FAIL  header: the current page stands out after going to one by its address and back by a button
      Overview stands out: still ["Settings"], want ["Overview"]
```

**The rate set again after it was edited uses the figures it had when it was chosen**

```
FAIL  Settings: rates can be added, changed, set on a line and deleted
      the line running at the rate: still [15,"Default"], want [20,"Fast"]
```

**The roster popup keeps the line the browser sent**

```
FAIL  Settings: the shift schedule popup writes the roster tags of the chosen line
      shift 3 off: still true, want false
```

## tests/kpi.js

**The note is not written to its tag**

```
FAIL  Overview: the pencil unlocks the note, and the note lands in its tag
      the tag: still "Take notes here and they will be saved to a tag for later use.", want "Filter due 1798537322412"
```

**A tile opens no popup**

```
FAIL  Overview: each tile opens its own history, by click and by key
      locator.waitFor: Timeout 20000ms exceeded.
```

**Daily Production opens no popup**

```
FAIL  Overview: a history popup fits the window and its close button works
      locator.waitFor: Timeout 20000ms exceeded.
```

**Every header control opens the wrong page**

```
FAIL  header: Dashboard button
      the address is http://localhost:8091/data/perspective/client/KPI/
FAIL  header: Overview button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Trending button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Alarming button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: Settings button
      locator.waitFor: Timeout 20000ms exceeded.
FAIL  header: the five icons of a narrow window, by click and by key
      the page the icon opens: still "/data/perspective/client/KPI/"
```

**A sparkline opens no popup**

```
FAIL  Dashboard: an indicator, a gauge, a value and a sparkline open the history of their tag, by click and by key
      locator.waitFor: Timeout 20000ms exceeded.
```

**The line chosen is not used**

```
FAIL  Overview: the line dropdown changes the six values, and each opens its history
      the oil pressure of line 5: still false, want true
```

**A power bar opens no popup**

```
FAIL  Overview: an active power bar opens the history of its line
      locator.waitFor: Timeout 20000ms exceeded.
```

**The history path names another historian**

```
FAIL  Trending: both pens have data, and a tag from the browser becomes a pen
      both pens: still "Pen Name\nCurrent Value\nMinimum\nMaximum\nAverage\nX Trace\nNo Trend Data Source available.\n(Bad_NotFound)\nDaily Production\nNo Trend Data Source available.\n(Bad_NotFound)\nDaily Production Expected"
```

**The interval, period and dates chosen are not used**

```
FAIL  Overview: the bar chart follows its period, interval, aggregation and dates
      DD/MM dates on the axis: still "Daily Production (cases) Daily Production Expected (cases) 1,000 0 1,000 2,000 L 09:00 12:00 15:00 18:00 21:00 00:00 03:00 06:00 09:00 Date"
```

**The alarm table asks another tag provider**

```
FAIL  Alarming: an alarm can be filtered, acknowledged and shelved
      alarms with DD/MM/YYYY times: still "0\nACTIVE\n0\nSHELVED\nFILTERS (7):\nActive, Unacknowledged\nActive, Acknowledged\nCleared, Unacknowledged\nPriority: Low\nPriority: Medium\nPriority: High\nPriority: Critical\nRemove All\nActive T
```

**The theme chosen is not used**

```
FAIL  Settings: each theme repaints the session
      the Light stylesheet: still "dark-cool.css"
```

**Point OPC to PDS puts the provider name into the item path**

```
FAIL  TagSetup: Export PDS downloads the simulator programme, and Point OPC to PDS repairs an item path
      the item path back: still "ns=1;s=[Launchpad][launchpad]KPI/AirPressure", want "ns=1;s=[Launchpad]KPI/AirPressure"
```

**The aggregation chosen is not used**

```
FAIL  Overview: the trend changes its aggregation without opening, and opens on a click
      the least of each hour, drawn lower: still 27.74310416666667
```

**A step with no reading is drawn as zero**

```
FAIL  Overview: every tile draws its day, from its first reading on
      Ambient Temperature: a line that does not start with a leap: still [22.66,1.1,1.08,1.45,1.62,1.33,1.35,1.35,1.26,1.46,1.25,0.35,0.17,0.46,1.14,1.01,0.65,0.31,0.64,0.71,0.18,0.01,0,0.12,0.36,0.43,0.21,0.21,0.54,1.21,1.06,1.07,1.6,1.56,
```

**Every button is painted as the chosen one**

```
FAIL  header: Trending button
      Trending stands out as the current page: still ["Overview","Dashboard","Trending","Alarming","Settings"], want ["Trending"]
```

**Both lines of a trend have one colour**

```
FAIL  Overview: the trend changes its aggregation without opening, and opens on a click
      the two lines are drawn in 1 colour: rgb(34, 154, 214)
```

**The header waits for a message from the page**

```
FAIL  header: the current page stands out after going to one by its address and back by a button
      Overview stands out: still ["Dashboard"], want ["Overview"]
```

**Trending is saved with a history provider Edge does not have**

```
FAIL  header: Trending button
      requests the gateway answered with an error: got ["http://localhost:8091/data/perspective/fetch/Edge/99df2841-8b05-4d75-97a7-210f11d8c98c"], want []
FAIL  Trending: both pens have data, and a tag from the browser becomes a pen
      requests the gateway answered with an error: got ["http://localhost:8091/data/perspective/fetch/Edge/d6902478-f0f5-4fbb-8bf0-943e9c052283"], want []
```

**Point OPC to PDS rewrites type definitions as well**

```
FAIL  TagSetup: Export PDS downloads the simulator programme, and Point OPC to PDS repairs an item path
      it changed OEE's definitions: {"count":1,"files":["tag-type-definition/launchpad/OEE/udts.json"],"state":"1 tag file(s) are older than this build - the simulator is running the definitions it was installed with. Reinstall them with th
```

## tests/dashboard.js

**Select does not choose the icon**

```
FAIL  add: every detail, a widget with its parameters, save, and Refresh shows a change made elsewhere
      the icon chosen: still "dashboard", want "local_shipping"
```

**Choosing a dashboard does nothing**

```
FAIL  the dropdown opens a dashboard at its own address, and the address opens it directly
      locator.click: Timeout 20000ms exceeded.
```

**Initiate Dashboard does nothing**

```
FAIL  with no dashboard to show, Initiate Dashboard loads the list again
      locator.waitFor: Timeout 20000ms exceeded.
```

**The forward arrow does nothing**

```
FAIL  the icon picker pages forward, back, to the end and to the start
      the next page: still "3d_rotation,toggle_on,toggle_off,star_outline,star_half"
```

**Cancel keeps what was typed in the details**

```
FAIL  details: Cancel puts the settings back, and a missing name, a missing or a taken address is refused
      the name back: still false, want true
```

**A widget's settings are not saved**

```
FAIL  edit: move, resize, reconfigure and delete a widget; Cancel keeps nothing
      locator.waitFor: Timeout 20000ms exceeded.
          44 × locator resolved to visible <div tabindex="1" id="popup-widget-parameters" class="popup ia_popup popup-modal">…</div>
```

**Yes deletes nothing**

```
FAIL  delete: No keeps the dashboard, Yes removes it with its widgets
      it is gone: still true, want false
```

## tests/screens.js

**The rules for a short window are gone**

```
FAIL  the page itself never scrolls at the sizes between
      OEE at 1366x700: still ["scrolls: ia.container.flex \"Notepad:\" 289x107 in 289x79","scrolls: ia.input.text-area \"\" 261x54 in 261x40","scrolls: ia.container.flex \"OEE Line 1 8.5% Line 2 62.0% Line 3 51.5\" 289x216 in 289x203","scro
```

**Labels and buttons are taller than the page**

```
FAIL  1366x640 OEE/line-view
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.inp
FAIL  1366x640 OEE/
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.inp
FAIL  1366x640 OEE/production-summary
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.inp
FAIL  1366x640 OEE/settings
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.inp
FAIL  1366x640 OEE popup Shift Schedule...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.in
FAIL  1366x640 OEE popup Line Rates...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.in
FAIL  1366x640 OEE popup Project Settings...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window: ia.in
FAIL  1366x640 OEE historical and line summary
      locator.click: Timeout 20000ms exceeded.
          - locator resolved to <button data-component="ia.input.button" data-component-path="C$0:0:0:1:0.0:1" class="ia_button--primary psc-launchpad/oee/control/button-unselected button-primary ia-button popup-not-draggable">…</button>
FAIL  1366x640 OEE settings with the Check and Setup transcripts
      a clean Check result: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1136x1316 in 1136x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Line View\"","off the window
```

**Labels and buttons are taller than the page**

```
FAIL  1366x640 KPI/
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI/dashboard/dash2
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI/dashboard
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI/trending
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI/alarming
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI/settings
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.inp
FAIL  1366x640 KPI history popups and historical bar chart
      a clean historical bar chart: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off th
FAIL  1366x640 KPI dashboard editor, its details and a widget's settings
      a clean editor: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window: ia.i
FAIL  1366x640 KPI settings with the Check and Setup transcripts
      a clean Check result: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1366x1316 in 1366x51","off the window: ia.input.button \"Overview\"","off the window: ia.input.button \"Dashboard\"","off the window
```

**Labels and buttons are taller than the page**

```
FAIL  1920x1080 OEE/line-view
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Line Line 1 Refresh Realtime Historical \" 1896x702 in 1896x72","scrolls: ia.container.f
FAIL  1920x1080 OEE/production-summary
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Line Summary Line Period Yesterday To\" 1896x704 in 1896x76"]
FAIL  1920x1080 OEE/
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Australia\" 468x1300 in 468x40","cut off: ia.display.label \"Australia\"","scrolls: ia.c
FAIL  1920x1080 OEE/settings
      a clean page: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Gateway setup Creates the OEE database, \" 1920x9346 in 1920x1028","off the window: ia.d
FAIL  1920x1080 OEE popup Line Rates...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Gateway setup Creates the OEE database, \" 1920x9346 in 1920x1028","scrolls: ia.contain
FAIL  1920x1080 OEE popup Shift Schedule...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Gateway setup Creates the OEE database, \" 1920x9346 in 1920x1028","scrolls: ia.contain
FAIL  1920x1080 OEE popup Project Settings...
      a clean popup: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Gateway setup Creates the OEE database, \" 1920x9346 in 1920x1028","scrolls: ia.contain
FAIL  1920x1080 OEE historical and line summary
      locator.click: Timeout 20000ms exceeded.
          - locator resolved to <button data-component="ia.input.button" data-component-path="C$0:0:0:1:0.0:1" class="ia_button--primary psc-launchpad/oee/control/button-unselected button-primary ia-button popup-not-draggable">…</button>
FAIL  1920x1080 OEE settings with the Check and Setup transcripts
      a clean Check result: still ["scrolls: ia.container.flex \"Overview Line View Production Summary Se\" 1690x1316 in 1690x51","scrolls: ia.container.flex \"Gateway setup Creates the OEE database, \" 1920x9346 in 1920x1028","off the wind
```

**Labels and buttons are taller than the page**

```
FAIL  1920x1080 KPI/dashboard/dash2
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Line 1 Battery vs Prod Rate Aggregation:\" 578x2660 in 578x413","off the window: ia.disp
FAIL  1920x1080 KPI/
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Australia\" 419x1300 in 419x40","cut off: ia.display.label \"Australia\"","scrolls: ia.c
FAIL  1920x1080 KPI/dashboard
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Realtime Historical Period: Last 24 hour\" 859x2657 in 859x491","off the window: ia.disp
FAIL  1920x1080 KPI/trending
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51"]
FAIL  1920x1080 KPI/settings
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Gateway setup Creates the KPI database, \" 1880x10604 in 1880x988","off the window: ia.d
FAIL  1920x1080 KPI/alarming
      a clean page: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51"]
FAIL  1920x1080 KPI history popups and historical bar chart
      a clean historical bar chart: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Australia\" 419x1300 in 419x40","cut off: ia.display.label \"Australia\"
FAIL  1920x1080 KPI dashboard editor, its details and a widget's settings
      a clean editor: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Editing: Dashboard 1 Edit Details Realti\" 1920x1383 in 1920x1028","scrolls: ia.contai
FAIL  1920x1080 KPI settings with the Check and Setup transcripts
      a clean Check result: still ["scrolls: ia.container.flex \"Overview Dashboard Trending Alarming Set\" 1920x1316 in 1920x51","scrolls: ia.container.flex \"Gateway setup Creates the KPI database, \" 1880x10604 in 1880x988","off the wind
```

**The Performance column is 80 px wide**

```
FAIL  1366x640 OEE historical and line summary
      a clean summary of one line: still ["cut off: ia.display.table \"Performance\" \"Performance\""]
```

**The plot clips its last label**

```
FAIL  1366x640 KPI/dashboard
      a clean page: still ["cut off: ia.chart.timeseries \"\" \"06:00\"","cut off: ia.chart.timeseries \"\" \"09:00\"","cut off: ia.chart.timeseries \"\" \"12:00\"","cut off: ia.chart.timeseries \"\" \"15:00\"","cut off: ia.chart.timeseries
```

**A chart may outgrow its room**

```
FAIL  1366x640 KPI/dashboard
      a clean page: still ["cut off: ia.chart.timeseries \"\" \"06:00\"","cut off: ia.chart.timeseries \"\" \"09:00\"","cut off: ia.chart.timeseries \"\" \"12:00\"","cut off: ia.chart.timeseries \"\" \"15:00\"","cut off: ia.chart.timeseries
```

**The state and name columns are narrow**

```
FAIL  1366x640 KPI/alarming
      a clean page: still ["cut short: ia.display.alarmstatustable \"Cleared, Unacknowledged\" \"Cleared, Unacknowledged\"","cut off: ia.display.alarmstatustable \"Cleared, Unacknowledged\" \"Cleared, Unacknowledged\"","cut short: ia.displa
```

**A trend has no room for its last label**

```
FAIL  1366x640 OEE/line-view
      a clean page: still ["cut off: ia.chart.timeseries \"\" \"18:00\"","no room for the last label: ia.chart.timeseries \"21:00 00:00 03:00 06:00 09:00 12:00 15:0\""]
FAIL  1366x640 KPI/dashboard/dash2
      a clean page: still ["no room for the last label: ia.chart.timeseries \"21:00 00:00 03:00 06:00 09:00 12:00 15:0\""]
FAIL  1366x640 KPI/dashboard
      a clean page: still ["cut off: ia.chart.timeseries \"\" \"18:00\"","no room for the last label: ia.chart.timeseries \"21:00 00:00 03:00 06:00 09:00 12:00 15:0\""]
```

**US dates and 12-hour times in the date fields**

```
FAIL  1366x640 KPI history popups and historical bar chart
      a clean popup: still ["a 12-hour time","a US unit or date"]
```

**Dropdowns squashed to a circle**

```
FAIL  1366x640 KPI dashboard editor, its details and a widget's settings
      a clean editor: still ["squashed: ia.input.dropdown \"Maximum\" 20 wide"]
```

## tests/rollover.js

**The self-heal does not leave an interval alone in its first two minutes**

```
FAIL  midnight closes the last hour with its production, opens the first, and starts the day again
      rows of 23:00 without their figures: got [{"line_name":"Line 1","hour_seconds_elapsed":0,"hour_production_count":0,"hour_oee":1,"target_production_count":0},{"line_name":"Line 2","hour_seconds_elapsed":0,"hour_production_count":0,"hou
```

**Setup opens no row for the hour in progress**

```
FAIL  before: every line has a row for the hour in progress, and a wrong anchor and old rows are planted
      an hour row for each line: still [], want ["Line 1","Line 2","Line 3","Line 4","Line 5","Line 6","Line 7"]
```

**The Edge store hands a dataset whole and decimal numbers in one column**

```
FAIL  the pages can read the live hours beside the seeded ones
      {"action":"stats","error":"Traceback (most recent call last):\n  File \"<<Edge/lp_init:doGet>>\", line 53, in doGet\n  File \"<module:launchpad.store>\", line 687, in hourlyStats\n  File \"<module:launchpad.store>\", line 563, in _dat
```

**The shift in progress is opened by the schedule, at the minute Setup wrote it**

```
FAIL  before: every line has a row for the hour and the shift in progress, and a wrong anchor and old rows are planted
      lines with a row for the shift in progress, from its start: got [], want ["Line 1","Line 2","Line 3","Line 4","Line 5","Line 6","Line 7"]
```

**The purge keeps 400 days, the self-heal does nothing, a shift's end is not recorded, an hour's end raises an error**

```
FAIL  every five minutes: the self-heal puts a wrong anchor right
      the anchor back at the counter: still false, want true
FAIL  a shift change closes the row of the old shift and opens one for the new, on every line
      rows of shift 1 not closed at the change: got [{"line_name":"Line 1","shift":"1","shift_end":null,"shift_production_count":0},{"line_name":"Line 2","shift":"1","shift_end":null,"shift_production_count":0},{"line_name":"Line 3","shift"
FAIL  midnight closes the last hour with its production, opens the first, and starts the day again
      an hour row for each line after midnight: still [], want ["Line 1","Line 2","Line 3","Line 4","Line 5","Line 6","Line 7"]
FAIL  midnight purges rows older than 335 days and keeps the rest
      old rows left in hour: still ["334 days","336 days"], want ["334 days"]
FAIL  no script failed on the way
      log lines: got ["jvm 1    | 2026/12/29 11:30:00 | E [t.e.dispatcher                ] [00:00:00.081]: ([launchpad]OEE/Demo/Line 4/HourOee/CurrentInterval, valueChanged) Error executing tag event script: Traceback (most recent call last
```

## The accessibility check

**The ink of the dark themes on the light themes' buttons**

```
a11y-check, light theme: 22 findings, all colour contrast
  OEE/ color-contrast: #14181a on #0e6794 2.88:1 (10.1pt (13.5px))
  OEE/ color-contrast: #14181a on #0e6794 2.88:1 (10.5pt (14px))
  OEE/line-view color-contrast: #14181a on #0e6794 2.88:1 (10.1pt (13.5px))
  KPI/ color-contrast: #14181a on #0e6794 2.88:1 (10.1pt (13.5px))
  KPI/alarming color-contrast: #14181a on #0e6794 2.88:1 (10.1pt (13.5px))
  KPI/dashboard color-contrast: #14181a on #0e6794 2.88:1 (10.1pt (13.5px))```
