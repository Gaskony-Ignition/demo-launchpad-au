// Setup: the buttons on both Settings pages, and every action of the two WebDev routes, on a gateway that is set up.
//
//   node tests/setup.js                 needs LP_CONTAINER, whose tag files, log and restart it uses
const { execFileSync } = require('child_process');
const t = require('./lib');
const { test, ok, same, becomes, tag, setTag, sql, ask, route, button, EDGE } = t;

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const DATA = '/usr/local/bin/ignition/data';
const L1 = 'OEE/Demo/Line 1';
const act = async (proj, action, extra) => { const r = await route(proj, action, extra); if (r.status !== 200 || !r.json.ok) throw new Error(`${proj} ${action}: ${r.status} ${r.text.slice(0, 600)}`); return r.json; };
const one = async (db, text, args) => (await sql(db, text, args))[0][0];
const said = (page) => page.evaluate(() => document.body.innerText);
const HOUR = 'SELECT COUNT(*) FROM ex_launchpad_oee_hour';

const ACTIONS = {
  OEE: ['status', 'check', 'setup', 'initTables', 'setupShifts', 'seedHistory', 'initDemoTags', 'resetDemoTags', 'heal', 'diag', 'parity', 'stats', 'intervals'],
  KPI: ['status', 'check', 'setup', 'initDashboard', 'backfill', 'repairBackfill'],
};
for (const proj of ['OEE', 'KPI']) {
  test(`${proj} route: every action refuses a caller who has not signed in`, async () => {
    for (const action of ACTIONS[proj]) {
      const url = `${t.URL}/system/webdev/${t.project(proj)}/${proj === 'OEE' ? 'lp_init' : 'kpi_init'}?action=${action}`;
      same((await fetch(url)).status, 401, `${action} with no credentials`);
      // Once only: a few wrong passwords in a row lock the account.
      if (action === 'status') same((await fetch(url, { headers: { Authorization: 'Basic ' + Buffer.from('admin:wrong').toString('base64') } })).status, 401, 'a wrong password');
    }
  }, { serial: true });
  test(`${proj} route: check and setup find everything in place and change nothing`, async () => {
    const { check } = await act(proj, 'check');
    ok(check.ok, `check: ${JSON.stringify(check)}`);
    const { setup } = await act(proj, 'setup');
    same(setup.errors || [], [], 'errors from setup');
    same(setup.tags, 'already present', 'the tags');
    same(setup.configScan, 'skipped - nothing new to register', 'the config scan');
  }, { serial: true });
}

test('OEE route: status, stats, intervals and diag read what the tags and tables hold', async () => {
  const s = await act('OEE', 'status');
  same(s.lines, [1, 2, 3, 4, 5, 6, 7].map((n) => `Line ${n}`), 'the lines');
  ok(Object.values(s.tags).every((v) => /\(Good\)$/.test(v)), `every tag good: ${JSON.stringify(s.tags)}`);
  const { stats } = await act('OEE', 'stats');
  same(stats.perLine.length, 7, 'lines in stats');
  if (!EDGE) {
    const end = new Date(); end.setMinutes(0, 0, 0);
    same(stats.hourlyRows, await one('OEE', `${HOUR} WHERE hour_timestamp >= ? AND hour_timestamp <= ?`, [+end - 86400000, +end]), 'hourly rows');
  }
  ok(stats.shiftRows > 7 && stats.dailyRows >= 7, `shift and day rows: ${JSON.stringify(stats)}`);
  await becomes('intervals agrees with the tag', async () => Math.abs((await act('OEE', 'intervals')).intervals['Line 1'].DayOee.O - await tag(`${L1}/DayOee/O`)) < 0.01, true);
  const { diag } = await act('OEE', 'diag');
  ok(diag.hourlyStatsRows >= 22, `hourly rows of line 1: ${JSON.stringify(diag.hourlyStatsRows || diag.hourlyStatsError)}`);
  if (EDGE) same(diag.hist, [['(no database on this edition)', '0']], 'history on Edge');
  else ok(diag.hist.length === 3 && diag.hist.every((r) => Number(r[1]) > 100), `history of three KPI tags: ${JSON.stringify(diag.hist)}`);
}, { serial: true });

test('OEE route: parity finds the file store and the database in agreement', async () => {
  const { parity } = await act('OEE', 'parity');
  if (EDGE) return same(parity.comparable, false, 'nothing to compare with on Edge');
  same(parity.results.filter((r) => !r.match), [], 'differences');
  same(parity.results.length, 7, 'reads compared');
}, { serial: true });

test('OEE route: setupShifts puts a changed roster back, and only what changed', async () => {
  await setTag(`${L1}/Schedule/1/StartTime`, 2300);
  await becomes('the changed time', () => tag(`${L1}/Schedule/1/StartTime`), 2300);
  same((await act('OEE', 'setupShifts')).result.tagsWritten, 1, 'tags written');
  same(await tag(`${L1}/Schedule/1/StartTime`), 2200, 'the start of shift 1');
}, { serial: true });

test('OEE route: resetDemoTags zeroes the run times, and initDemoTags fills in the day so far', async () => {
  await setTag('OEE/Demo/Line 2/Config/TargetRate', 99);
  await act('OEE', 'resetDemoTags');
  ok(await tag('OEE/Demo/Line 2/DayOee/RunSeconds') < 60, 'run seconds go back to zero');
  same(await tag('OEE/Demo/Line 2/Config/TargetRate'), 15, 'the target rate');
  await act('OEE', 'initDemoTags');
  const now = new Date((await ask({ read: ['[System]Gateway/CurrentDateTime'] }))[0].value);
  const day = (now.getHours() * 60 + now.getMinutes()) * 60;
  const run = await tag('OEE/Demo/Line 2/DayOee/RunSeconds');
  ok(run > day * 0.9 - 60 && run < day + 120, `run seconds ${run} of a day ${day} s old`);
}, { serial: true });

test('OEE route: heal restarts an interval whose anchor is wrong, and leaves a healthy one', async () => {
  await act('OEE', 'initDemoTags');
  await act('OEE', 'heal');
  same((await act('OEE', 'heal')).heal.healed, 0, 'healed on a healthy gateway');
  // An interval in its first two minutes is left to its own rollover: in those of a new day, the shift is the one to break.
  const now = new Date((await ask({ read: ['[System]Gateway/CurrentDateTime'] }))[0].value);
  const interval = now.getHours() === 0 && now.getMinutes() < 5 ? 'ShiftOee' : 'DayOee';
  const at = `${L1}/${interval}/StartCounter`;
  await setTag(at, 9999999);
  await becomes('the wrong anchor', () => tag(at), 9999999);
  const { heal } = await act('OEE', 'heal');
  ok(heal.healed === 1 && new RegExp(`Line 1 ${interval}: anchor`).test(heal.detail[0]), `what it healed: ${JSON.stringify(heal)}`);
  ok(Math.abs(await tag(at) - await tag(`${L1}/Plc/ProductionCounter`)) < 30, 'the anchor is back at the counter');
  await act('OEE', 'initDemoTags');
}, { serial: true });

test('OEE route: heal opens the row of an hour that has none, and opens that of a shift in progress again', async () => {
  // What a schedule that leaves a shift and comes straight back does to the row, and what an hour begun with the gateway off lacks.
  const hour = new Date((await ask({ read: ['[System]Gateway/CurrentDateTime'] }))[0].value).setMinutes(0, 0, 0);
  const L3 = `${t.TAGS}OEE/Demo/Line 3`;
  const [shift, start] = (await ask({ read: [`${L3}/Schedule/CurrentShift`, `${L3}/Schedule/CurrentShiftStartTime`] })).map((r) => +new Date(r.value));
  const d = new Date(start); const pad = (n) => String(n).padStart(2, '0'); const file = `launchpad-oee/shift/${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  const mine = (r) => r.line_name === 'Line 3' && Number(r.shift) === shift && r.shift_start === start;
  const ends = async () => (EDGE ? t.stored(file).filter(mine).map((r) => r.shift_end || null)
    : (await sql('OEE', 'SELECT shift_end FROM ex_launchpad_oee_shift WHERE line_name = ? AND shift = ? AND shift_start = ?', ['Line 3', shift, start])).map(([end]) => end));
  const hours = async () => (EDGE ? t.storedDays('hour').filter((r) => r.line_name === 'Line 3' && r.hour_timestamp === hour).length : one('OEE', `${HOUR} WHERE line_name = 'Line 3' AND hour_timestamp = ?`, [hour]));
  await becomes('the shift open', ends, [null]);
  // The same check runs by itself on the minute: keep clear of it until both are seen gone.
  await becomes('the middle of a minute', () => new Date().getSeconds(), (v) => v > 4 && v < 45, 25000);
  if (EDGE) {
    t.editStore(file, (rows) => { rows.find(mine).shift_end = Date.now(); });
    const h = new Date(hour); t.editStore(`launchpad-oee/hour/${h.getFullYear()}-${pad(h.getMonth() + 1)}-${pad(h.getDate())}.json`, (rows) => rows.filter((r) => r.line_name !== 'Line 3' || r.hour_timestamp !== hour));
  } else {
    await ask({ update: 'UPDATE ex_launchpad_oee_shift SET shift_end = ? WHERE line_name = ? AND shift = ? AND shift_start = ?', args: [Date.now(), 'Line 3', shift, start], db: 'OEE' });
    await ask({ update: 'DELETE FROM ex_launchpad_oee_hour WHERE line_name = ? AND hour_timestamp = ?', args: ['Line 3', hour], db: 'OEE' });
  }
  same([(await ends()).map((e) => e > 0), await hours()], [[true], 0], 'the shift closed, the hour gone');
  // The first two minutes of an hour or a shift belong to the tag scripts.
  await becomes('the shift open again, in the same row, and a row for the hour', async () => { await act('OEE', 'heal'); return [await ends(), await hours()]; }, [[null], 1], 130000);
}, { serial: true });

for (const [line, how] of [['Line 4', 'by its tag'], ['Line 5', 'in Settings']]) {
  test(`OEE: a shift switched off and on twice within a minute, ${how}, has one open row again`, async ({ page, go }) => {
    const at = `OEE/Demo/${line}/Schedule`;
    const shift = Number(await tag(`${at}/CurrentShift`));
    const open = async () => (EDGE ? t.storedDays('shift').filter((r) => r.line_name === line && r.shift_end == null).map((r) => Number(r.shift))
      : (await sql('OEE', 'SELECT shift FROM ex_launchpad_oee_shift WHERE line_name = ? AND shift_end IS NULL', [line])).map(([n]) => Number(n)));
    await becomes('the shift open', open, [shift], 70000);
    if (how === 'in Settings') {
      await go('OEE', '/settings');
      await t.choose(page, page.locator('.ia_dropdown:visible').nth(1), line);
      await button(page, 'Shift Schedule...').click();
      await page.getByText(`${line} Shifts`).waitFor();
    }
    await becomes('the start of a minute', () => new Date().getSeconds(), (v) => v > 4 && v < 20, 50000);
    for (const on of [false, true, false, true]) {
      if (how === 'in Settings') await page.locator('.ia_popup').last().locator('.ia_checkbox').nth(shift - 1).click();
      else await ask({ write: { [`${t.TAGS}${at}/${shift}/ShiftEnabled`]: on } });
      await becomes(on ? 'the shift on' : 'the shift off', async () => Number(await tag(`${at}/CurrentShift`)), on ? shift : 0);
      await new Promise((r) => setTimeout(r, 2000));
    }
    await becomes('one open row', open, [shift], 75000);
    await new Promise((r) => setTimeout(r, 62000));
    same(await open(), [shift], 'open rows a minute later');
  }, { serial: true });
}

if (EDGE) test('OEE: a day file is replaced whole, so a gateway killed in the middle of a write keeps it', async () => {
  // A second name for the file as it is now. Written in place, the change would show under both; replaced, the old one stays.
  const inside = (c) => execFileSync('docker', ['exec', '-u', 'ignition', t.CONTAINER, 'sh', '-c', `cd /usr/local/bin/ignition/data/launchpad-oee/hour && f=$(ls *.json | tail -1) && ${c}`], { encoding: 'utf8' });
  await becomes('the middle of a minute', () => new Date().getSeconds(), (v) => v > 12 && v < 50, 30000);
  inside('ln -f "$f" ../held && md5sum ../held > ../sum');
  try {
    await becomes('the file written again', () => inside('cmp -s "$f" ../held && echo same || echo other').trim(), 'other', 75000);
    same(inside('md5sum -c ../sum 2>&1 || true').trim(), '../held: OK', 'the file as it was');
  } finally { inside('rm -f ../held ../sum'); }
}, { serial: true });

test('OEE route: initTables leaves existing tables alone; seedHistory replaces the history', async () => {
  const before = EDGE ? 0 : await one('OEE', HOUR);
  same((await act('OEE', 'initTables')).skipped, 'OEE tables already present', 'initTables');
  if (!EDGE) {
    same(await one('OEE', HOUR), before, 'hour rows after initTables');
    await ask({ update: "INSERT INTO ex_launchpad_oee_hour (line_name, tag_folder, hour_timestamp) VALUES ('Old line', 'x', 1)", db: 'OEE' });
  }
  const { result } = await act('OEE', 'seedHistory');
  ok(result.hourRows > 4500 && result.shiftRows > 550, `rows seeded: ${JSON.stringify(result)}`);
  if (EDGE) {
    ok(t.stored(`launchpad-oee/hour/${t.isoDay(1)}.json`).length >= 7 * 23, 'yesterday has a row for each line and hour');
  } else {
    same(await one('OEE', `${HOUR} WHERE line_name = 'Old line'`), 0, 'rows from before');
    ok(await one('OEE', HOUR) >= result.hourRows, 'the rows are in the table');
    const hour = new Date(); hour.setMinutes(0, 0, 0);
    same([await one('OEE', `${HOUR} WHERE hour_timestamp = ?`, [+hour]), await one('OEE', 'SELECT COUNT(*) FROM ex_launchpad_oee_shift WHERE shift_end IS NULL')], [7, 7], 'open rows for the hour and shift in progress');
  }
}, { serial: true });

test('KPI route: status and initDashboard find the dashboards already there', async () => {
  same((await act('KPI', 'status')).tables.length, 6, 'tables');
  const d = await act('KPI', 'initDashboard');
  ok(d.skipped && d.dashboards === 2 && d.widgets === 41, `the dashboards: ${JSON.stringify(d)}`);
}, { serial: true });

// Samples older than an hour: the live recording cannot be confused with the seed there.
const seeded = async (back = 40) => (EDGE ? ask({ historyRows: `${t.TAGS}KPI/AirPressure`, hours: back }) : (async () => {
  const [[id]] = await sql('KPI', "SELECT id FROM sqlth_te WHERE tagpath = 'kpi/airpressure' AND retired IS NULL");
  let n = 0;
  for (const [p] of await sql('KPI', 'SELECT pname FROM sqlth_partitions')) n += await one('KPI', `SELECT COUNT(*) FROM ${p} WHERE tagid = ? AND t_stamp BETWEEN ? AND ?`, [id, Date.now() - back * 3600e3, Date.now() - 3600e3]);
  return n;
})());
test('KPI route: backfill leaves seeded history alone, and with force writes it again', async () => {
  const had = await seeded();
  ok(had >= 150, `Setup seeded ${had} samples of the air pressure older than an hour`);
  same((await act('KPI', 'backfill')).rows, 0, 'rows written over an existing seed');
  if (!EDGE) for (const [p] of await sql('KPI', 'SELECT pname FROM sqlth_partitions')) await ask({ update: `DELETE FROM ${p} WHERE t_stamp < ?`, args: [Date.now() - 3600e3], db: 'KPI' });
  const r = await act('KPI', 'backfill', '&force=1');
  ok(r.tagsSeeded >= 60 && r.rows >= r.tagsSeeded * 190, `what was seeded: ${JSON.stringify(r).slice(0, 300)}`);
  const n = await seeded();
  ok(n >= 150, `${n} samples of the air pressure older than an hour`);
}, { serial: true });

if (!EDGE) {
  test('KPI: on the first days of a month, history is seeded for the days before it as well', async () => {
    // A month that began a day ago: the historian's oldest partition is made to start there.
    const parts = () => sql('KPI', 'SELECT pname, start_time, end_time FROM sqlth_partitions ORDER BY start_time');
    const had = await parts(); const [name, start, end] = had[0];
    const began = Math.min(Date.now() - 86400e3, end - 3600e3);
    const put = (text, args = []) => ask({ update: text, args, db: 'KPI' });
    await put('UPDATE sqlth_partitions SET start_time = ? WHERE pname = ?', [began, name]);
    await put('UPDATE sqlth_te SET created = ? WHERE retired IS NULL', [Date.now() - 3600e3]);  // and its tags an hour ago
    try {
      const r = await act('KPI', 'backfill', '&force=1');
      ok(!r.samplesOutsideAnyPartition, `samples with nowhere to go: ${JSON.stringify(r).slice(0, 300)}`);
      const n = await ask({ historyRows: `${t.TAGS}KPI/AirPressure`, from: Date.now() - 47 * 3600e3, to: began - 1, alone: true });
      const want = Math.floor((began - Date.now() + 47 * 3600e3) / 900e3);
      ok(n >= want - 2, `${n} samples from before the month, want ${want}`);
    } finally {
      for (const [made] of (await parts()).filter((p) => !had.some((h) => h[0] === p[0]))) {
        await put(`INSERT INTO ${name} SELECT * FROM ${made}`); await put(`DROP TABLE ${made}`); await put('DELETE FROM sqlth_partitions WHERE pname = ?', [made]);
      }
      await put('UPDATE sqlth_partitions SET start_time = ? WHERE pname = ?', [start, name]);
    }
  }, { serial: true });
  test('KPI: a chart draws what the history holds now, not what it held a minute ago', async ({ page, ctx, go }) => {
    // The expected line is level with 1,900 the whole day long. The height of the scale does not tell: the tag records
    // that value every minute, and one sample after the history is gone is enough for a scale up to 2,000.
    const drawn = (p) => p.locator('.psc-launchpad\\/kpi\\/fit-line-chart').evaluate((e) => {
      const y = [...e.querySelectorAll('svg text')].filter((x) => /^[\d,]+$/.test(x.textContent)).map((x) => x.getBoundingClientRect()).map((b) => b.top + b.height / 2);
      const middle = (Math.min(...y) + Math.max(...y)) / 2;
      const high = (line) => { const at = line.getScreenCTM(); const n = line.getTotalLength(); return [...Array(50).keys()].filter((k) => line.getPointAtLength(n * k / 49).matrixTransform(at).y < middle).length; };
      return [...e.querySelectorAll('svg path')].filter((l) => l.getBoundingClientRect().width > e.clientWidth / 2 && l.getTotalLength()).some((l) => high(l) > 40);
    });
    await go('KPI', '/');
    await becomes('the day drawn', () => drawn(page), true);
    try {
      for (const [p] of await sql('KPI', 'SELECT pname FROM sqlth_partitions')) await ask({ update: `DELETE FROM ${p}`, db: 'KPI' });
      const [[id]] = await sql('KPI', "SELECT id FROM sqlth_te WHERE tagpath = 'kpi/dailyproductionexpected' AND retired IS NULL");
      const [[now]] = await sql('KPI', 'SELECT pname FROM sqlth_partitions ORDER BY start_time DESC LIMIT 1');
      await ask({ update: `INSERT INTO ${now} (tagid, intvalue, dataintegrity, t_stamp) VALUES (?, 1900, 192, ?)`, args: [id, Date.now()], db: 'KPI' });
      const empty = await ctx.newPage();
      await t.openPage(empty, t.URL, 'KPI', '/');
      const top = () => empty.locator('.psc-launchpad\\/kpi\\/fit-line-chart').evaluate((e) => Math.max(0, ...[...e.querySelectorAll('svg text')].map((x) => Number(x.textContent.replace(/,/g, '')) || 0)));
      await becomes('a chart that has read its history: the one sample', top, (v) => v >= 1500);
      ok(!(await drawn(empty)), 'the day is still drawn after its history has gone');
    } finally {
      await act('KPI', 'backfill', '&force=1');
    }
    const full = await ctx.newPage();
    await t.openPage(full, t.URL, 'KPI', '/');
    await becomes('the day drawn again', () => drawn(full), true);
  }, { serial: true });
}

const misfile = async () => {  // put one integer tag's samples in the wrong column, as an old seed did
  const [[id]] = await sql('KPI', "SELECT id FROM sqlth_te WHERE tagpath = 'kpi/dailyproduction' AND retired IS NULL");
  // The partition that holds the most of it: on the first days of a month that is the month before.
  const held = await Promise.all((await sql('KPI', 'SELECT pname FROM sqlth_partitions')).map(async ([name]) => [await one('KPI', `SELECT COUNT(*) FROM ${name} WHERE tagid = ?`, [id]), name]));
  const [[, p]] = held.sort((a, b) => b[0] - a[0]);
  const bad = () => one('KPI', `SELECT COUNT(*) FROM ${p} WHERE tagid = ? AND floatvalue IS NOT NULL`, [id]);
  await ask({ update: `UPDATE ${p} SET floatvalue = intvalue, intvalue = NULL WHERE tagid = ? AND intvalue IS NOT NULL`, args: [id], db: 'KPI' });
  const n = await bad();
  ok(n > 10, `${n} samples misfiled`);
  return { bad, n };
};
test('KPI route: repairBackfill moves misfiled samples to their column', async () => {
  if (EDGE) return same((await act('KPI', 'repairBackfill')).result.note, 'not applicable on this edition', 'on Edge');
  const { bad, n } = await misfile();
  ok((await act('KPI', 'repairBackfill')).result.rowsRepaired >= n, 'rows repaired');
  same(await bad(), 0, 'samples still misfiled');
}, { serial: true });

test('KPI Settings: Repair columns and Re-seed history do what their routes do', async ({ page, go }) => {
  await go('KPI', '/settings');
  const m = EDGE ? null : await misfile();
  await button(page, 'Repair columns').click();
  await page.getByText(/^repaired: /).waitFor();
  if (m) same(await m.bad(), 0, 'samples still misfiled');
  if (!EDGE) for (const [p] of await sql('KPI', 'SELECT pname FROM sqlth_partitions')) await ask({ update: `DELETE FROM ${p} WHERE t_stamp < ?`, args: [Date.now() - 3600e3], db: 'KPI' });
  await button(page, 'Re-seed history').click();
  await page.getByText(/^re-seeded \d+ rows across 6\d tags/).waitFor();
  const n = await seeded();
  ok(n >= 150, `${n} samples of the air pressure older than an hour`);
}, { serial: true });

test('OEE Settings: Check names what is missing, and Set up this gateway puts it back', async ({ page, go }) => {
  // The shifts as the tag definition makes them, on lines never started: a gateway whose tags are in and no more.
  const made = { Enabled: false, 'Schedule/1/ShiftEnabled': false, 'Schedule/1/StartTime': 600, 'Schedule/1/StopTime': 1400, 'Schedule/2/ShiftEnabled': false, 'Schedule/2/StartTime': 1400,
    'Schedule/2/StopTime': 2200, 'Schedule/3/ShiftEnabled': false, 'Schedule/3/StartTime': 2200, 'Schedule/3/StopTime': 600 };
  await ask({ write: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].flatMap((n) => Object.entries(made).map(([leaf, v]) => [`${t.TAGS}OEE/Demo/Line ${n}/${leaf}`, v]))) });
  await go('OEE', '/settings');
  await button(page, 'Check').click();
  await page.getByText(/not ready: shifts/).waitFor();
  await button(page, 'Set up this gateway').click();
  await page.getByText(/SETUP COMPLETE/).waitFor();
  for (const n of [1, 7]) same([await tag(`OEE/Demo/Line ${n}/Schedule/2/ShiftEnabled`), await tag(`OEE/Demo/Line ${n}/Schedule/2/StartTime`)], [true, 600], `shift 2 of line ${n}`);
  await button(page, 'Check').click();
  await page.getByText(/everything is in place/).waitFor();
}, { serial: true });

test('OEE Settings: Set up this gateway, pressed again, leaves the shifts, rate and multiplier the user has set', async ({ page, go }) => {
  await t.ownSettings.make();
  try {
    await go('OEE', '/settings');
    await button(page, 'Set up this gateway').click();
    await page.getByText(/SETUP COMPLETE/).waitFor();
    await page.getByText(/writing the shift roster - already there, left as it is/).waitFor();
    await t.ownSettings.check('after Setup');
    await button(page, 'Check').click();
    await page.getByText(/everything is in place/).waitFor();
  } finally {
    await t.ownSettings.undo();
  }
}, { serial: true });

test('OEE: Setup leaves the rates and shifts alone while the counters read nothing, as they do when the tags load again', async () => {
  const counter = `${t.TAGS}OEE/Demo/Line 1/Plc/ProductionCounter`;
  const there = async () => (await ask({ read: [counter] }))[0].good;
  await t.ownSettings.make();
  await setTag('OEE/Demo/Line 1/Plc/ProductionCounter.Enabled', false);
  try {
    await becomes('the counter reading nothing', there, false);
    await act('OEE', 'setup');
    await t.ownSettings.check('after Setup');
  } finally {
    await setTag('OEE/Demo/Line 1/Plc/ProductionCounter.Enabled', true);
    await becomes('the counter back', there, true);
    await t.ownSettings.undo();
    await act('OEE', 'initDemoTags');
  }
}, { serial: true });

// What a gateway that was off for some hours comes back to: nothing recorded lately, and a history that is the user's own.
test('OEE: Setup after hours with the gateway off fills the gap, and leaves every hour and shift recorded before it, the one in progress too', async ({ page, go }) => {
  // The shift in progress on line 2, with its rate changed on the way: its whole row, but for what the minute adds to it.
  const openRow = async () => {
    const cols = ['shift_start', 'shift_end', 'start_production_count', 'start_reject_count', 'shift_rates', 'shift_timestamps', 'rate_name'];
    const rows = EDGE ? t.storedDays('shift').filter((r) => r.line_name === 'Line 2' && r.shift_end == null).map((r) => cols.map((c) => r[c] === undefined ? null : r[c]))
      : await sql('OEE', `SELECT ${cols.join(', ')} FROM ex_launchpad_oee_shift WHERE line_name = 'Line 2' AND shift_end IS NULL`);
    return rows.sort((a, b) => b[0] - a[0]);
  };
  await t.addRates([['Slow', 'units', 7.5, 'minute']]);
  const mark = new Date(); mark.setDate(mark.getDate() - 2); mark.setHours(0, 0, 0, 0);
  const figures = [{ hour_production_count: 123.5 }];
  let had;
  try {
    await t.setRate(page, go, 'Line 2', 'Slow: 7.5 units /minute', 7.5);
    await becomes('both rates in the row of the shift', async () => String((await openRow())[0][4]).split(',').slice(-2).map(Number), [15, 7.5]);
    const inProgress = await openRow();
    const since = new Date(); since.setHours(since.getHours() - 6, 0, 0, 0);
    const days = [0, 1, 2].map((n) => t.isoDay(n));
    had = await t.setHours('Line 2', mark, figures);
    // Every row from before the gap, as one line of text each, and how many hours the gap has.
    const older = async (table, key) => {
      const made = `${table}_production_count`;
      const rows = EDGE ? t.storedDays(table).filter((r) => r[key] < +since).map((r) => [r.line_name, r[key], r[made]])
        : await sql('OEE', `SELECT line_name, ${key}, CAST(${made} AS REAL) FROM ex_launchpad_oee_${table} WHERE ${key} < ?`, [+since]);
      return rows.map((r) => r.join(' ')).sort();
    };
    const gap = async () => (EDGE ? t.storedDays('hour').filter((r) => r.hour_timestamp >= +since).length : one('OEE', `${HOUR} WHERE hour_timestamp >= ?`, [+since]));
    if (EDGE) for (const d of days) for (const [table, key] of [['hour', 'hour_timestamp'], ['shift', 'shift_start']]) {
      if (t.hasStored(`launchpad-oee/${table}/${d}.json`)) t.editStore(`launchpad-oee/${table}/${d}.json`, (rows) => rows.filter((r) => r[key] < +since || (table === 'shift' && r.shift_end == null)));
    } else for (const [table, key, which] of [['hour', 'hour_timestamp', ''], ['shift', 'shift_start', 'AND shift_end IS NOT NULL']]) await ask({ update: `DELETE FROM ex_launchpad_oee_${table} WHERE ${key} >= ? ${which}`, args: [+since], db: 'OEE' });
    same(await gap(), 0, 'hours recorded in the gap');
    const before = { hour: await older('hour', 'hour_timestamp'), shift: await older('shift', 'shift_start') };
    ok(before.hour.length > 4500 && before.hour.some((r) => / 123\.5$/.test(r)), `${before.hour.length} hours to keep, the marked one among them`);
    await act('OEE', 'setup');
    const now = { hour: await older('hour', 'hour_timestamp'), shift: await older('shift', 'shift_start') };
    for (const table of ['hour', 'shift']) same(before[table].filter((r) => !now[table].includes(r)).slice(0, 3), [], `${table} rows lost`);
    ok(await gap() >= 7 * 6, `${await gap()} hours in the gap, want 6 on each of 7 lines`);
    same(await openRow(), inProgress, 'the row of the shift in progress');
  } finally {
    if (had) await t.setHours('Line 2', mark, had);
    await t.dropRates(['Slow']);
    await ask({ write: { [`${t.TAGS}OEE/Demo/Line 2/Config/TargetRate`]: 15, [`${t.TAGS}OEE/Demo/Line 2/Config/RateName`]: 'Default' } });
  }
}, { serial: true });

test('KPI: Setup after days with the gateway off fills the gap, and leaves every sample recorded before it', async () => {
  if (EDGE) {
    // Its historian takes no deletions, so nothing can be made to look lost: Setup adds nothing to a history that is whole.
    const held = () => ask({ historyRows: `${t.TAGS}KPI/AirPressure`, from: Date.now() - 40 * 3600e3, to: Date.now() - 2 * 3600e3 });
    const n = await held(); await act('KPI', 'setup');
    return ok(Math.abs(await held() - n) <= 1, `${await held()} samples of 38 hours, were ${n}`);
  }
  // Off for the last 30 hours, and back on just now.
  const off = Date.now() - 30 * 3600e3;
  const parts = (await sql('KPI', 'SELECT pname FROM sqlth_partitions')).map(([p]) => p);
  const [[id]] = await sql('KPI', "SELECT id FROM sqlth_te WHERE tagpath = 'kpi/airpressure' AND retired IS NULL");
  const all = async (from, to, col = 'COUNT(*)') => { let n = 0; for (const p of parts) n += await one('KPI', `SELECT COALESCE(${col}, 0) FROM ${p} WHERE t_stamp >= ? AND t_stamp < ?`, [from, to]); return n; };
  for (const p of parts) {
    await ask({ update: `DELETE FROM ${p} WHERE t_stamp >= ?`, args: [off], db: 'KPI' });
    await ask({ update: `UPDATE ${p} SET floatvalue = 777.25 WHERE tagid = ?`, args: [id], db: 'KPI' });
  }
  const before = [await all(0, off), await all(0, off, `SUM(CASE WHEN tagid = ${id} THEN floatvalue END)`)];
  ok(before[0] > 1000 && before[1] > 777, `samples to keep: ${before}`);
  await act('KPI', 'setup');
  same([await all(0, off), await all(0, off, `SUM(CASE WHEN tagid = ${id} THEN floatvalue END)`)], before, 'samples from before, and the air pressure they add up to');
  const filled = await ask({ historyRows: `${t.TAGS}KPI/AirPressure`, from: off, to: Date.now() - 3600e3 });
  ok(filled >= 110, `${filled} samples of the air pressure in the 29 hours of the gap, want 116`);
  await act('KPI', 'backfill', '&force=1');
}, { serial: true });

test('OEE: a config scan disturbs nothing: no tag restarts and no script fails', async () => {
  await ask({ scan: 'config' });
  const from = new Date().toISOString();
  const a = await t.counted();
  await becomes('the lines counting on', t.counted, (v) => v > a + 14, 40000);
  const log = execFileSync('sh', ['-c', `docker logs --since ${from} ${t.CONTAINER} 2>&1`], { encoding: 'utf8', maxBuffer: 1 << 28 });
  same(log.split('\n').filter((l) => /Error processing tag value|Shutting down tag/.test(l)).slice(0, 3), [], 'log lines');
}, { serial: true });

for (const [proj, file, ready] of [['OEE', 'tag-type-definition/launchpad/OEE/udts.json', /not ready: .*tagDefinitions/], ['KPI', 'tag-definition/launchpad/KPI/tags.json', /not ready: .*tagDefinitions/]]) {
  test(`${proj} Settings: Update tags puts back a definition that is not this build's`, async ({ page, go }) => {
    const at = `${DATA}/config/resources/core/ignition/${EDGE ? file.replace('/launchpad/', '/edge/') : file}`;
    const read = () => docker('exec', t.CONTAINER, 'cat', at);
    const good = JSON.stringify(JSON.parse(read()));
    docker('exec', t.CONTAINER, 'sed', '-i', '0,/"tagType": *"\\(AtomicTag\\|UdtType\\)"/s//&, "documentation": "an older build"/', at);
    ok(JSON.stringify(JSON.parse(read())) !== good, 'the file is changed');
    await go(proj, '/settings');
    await button(page, 'Check').click();
    await page.getByText(ready).waitFor();
    await button(page, 'Update tags').click();
    await page.getByText(/tags: installed \d+ resources/).waitFor({ timeout: 120000 });
    await page.getByText(/RESTART THE GATEWAY to finish/).waitFor();
    ok(!read().includes('an older build'), 'the shipped definition is back');
    ok(!/FAILED/.test(await said(page)), 'no step failed');
  }, { serial: true });
}

test('Setup and Check, in both projects, ask for that restart until it is done', async ({ page, go }) => {
  for (const proj of EDGE ? [process.env.LP_ONE] : ['OEE', 'KPI']) {
    await go(proj, '/settings');
    await button(page, 'Check').click();
    await page.getByText(/not ready: restart/).waitFor();
    await page.getByText(/RESTART THE GATEWAY to finish/).waitFor();
    await button(page, 'Set up this gateway').click();
    await page.getByText(/SETUP COMPLETE/).waitFor();
    await page.getByText(/RESTART THE GATEWAY to finish/).waitFor();
  }
}, { serial: true });

// On Edge KPI has a gateway of its own, and its own restart to do.
if (process.env.LP_ONE === 'KPI') test('KPI: after that restart the gateway is ready', async () => {
  docker('restart', t.CONTAINER);
  await t.until('the gateway running', async () => { const r = await fetch(`${t.URL}/StatusPing`).catch(() => null); return r && /"RUNNING"/.test(await r.text()); }, 180000);
  await becomes('everything in place', async () => { const r = await route('KPI', 'check'); return r.json ? r.json.check.ok : r.status; }, true, 120000);
}, { serial: true });

test('OEE: after that restart the gateway is ready and counts each unit once', async () => {
  docker('restart', t.CONTAINER);
  await t.until('the gateway running', async () => { const r = await fetch(`${t.URL}/StatusPing`).catch(() => null); return r && /"RUNNING"/.test(await r.text()); }, 180000);
  await becomes('everything in place', async () => { const r = await route('OEE', 'check'); return r.json ? r.json.check.ok : r.status; }, true, 120000);
  await act('OEE', 'initDemoTags');
  // 15 a minute from each line that is running. Half a minute is what is being measured, not a wait for something.
  const a = await t.counted(); const from = Date.now();
  await new Promise((r) => setTimeout(r, 30000));
  const rate = (await t.counted() - a) / 7 / ((Date.now() - from) / 60000);
  ok(rate > 2 && rate < 18, `${rate.toFixed(1)} units a minute from each line`);
}, { serial: true });

t.run();
