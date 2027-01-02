// OEE over a gateway that stops in the middle of a shift, an hour and a day, and comes back in the next ones.
//
//   tests/run.sh standard <zips> install stop      sets LP_TIMEZONE so the gateway's midnight is minutes away
const { execFileSync } = require('child_process');
const t = require('./lib');
const { test, ok, same, becomes, tag, sql, ask, EDGE } = t;

const [, sign, hh, mm] = /^GMT([+-])(\d\d):(\d\d)$/.exec(process.env.LP_TIMEZONE || '') || [];
if (!sign) { console.log('LP_TIMEZONE is not set: run this through tests/run.sh'); process.exit(2); }
const OFFSET = (sign === '-' ? -1 : 1) * (Number(hh) * 60 + Number(mm)) * 60000;
const DAY = 86400000;
const MIDNIGHT = Math.ceil((Date.now() + OFFSET) / DAY) * DAY - OFFSET;
const at = (min, s = 0) => MIDNIGHT + min * 60000 + s * 1000;  // minutes from midnight on the gateway's clock
const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms - Date.now())));
const LINE = 'Line 2'; const L = `OEE/Demo/${LINE}`;
const day = (ms) => new Date(ms + OFFSET).toISOString().slice(0, 10);
const SHIFT = ['shift', 'shift_start', 'shift_end', 'shift_production_count', 'shift_running_seconds', 'shift_seconds_elapsed', 'shift_rates', 'start_production_count'];
const HOUR = ['line_name', 'hour_timestamp', 'hour_production_count', 'hour_seconds_running', 'hour_oee'];
const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] === undefined ? null : r[c]]));

// The line's shift rows that began from 23:55 on, in order.
async function shifts(line = LINE, from = at(-6)) {
  const rows = EDGE ? t.storedDays('shift').filter((r) => r.line_name === line && r.shift_start >= from).map((r) => pick(r, SHIFT))
    : (await sql('OEE', `SELECT ${SHIFT.join(', ')} FROM ex_launchpad_oee_shift WHERE line_name = ? AND shift_start >= ?`, [line, from])).map((r) => Object.fromEntries(SHIFT.map((c, i) => [c, r[i]])));
  return rows.sort((a, b) => a.shift_start - b.shift_start).map((r) => ({ ...r, shift: Number(r.shift) }));
}
async function hours(start) {
  const rows = EDGE ? t.storedDays('hour').filter((r) => r.hour_timestamp === start).map((r) => pick(r, HOUR))
    : (await sql('OEE', `SELECT ${HOUR.join(', ')} FROM ex_launchpad_oee_hour WHERE hour_timestamp = ?`, [start])).map((r) => Object.fromEntries(HOUR.map((c, i) => [c, r[i]])));
  return rows.sort((a, b) => (a.line_name < b.line_name ? -1 : 1));
}
const roster = (n, start, stop, line = LINE) => { const a = `${t.TAGS}OEE/Demo/${line}/Schedule/${n}`; return ask({ write: { [`${a}/StartTime`]: start, [`${a}/StopTime`]: stop, [`${a}/ShiftEnabled`]: true } }); };
// Stop the gateway as its service is stopped, or pull its plug, and start it again after `meanwhile`.
// Resolves to when it was stopped, when it was told to start and when it ran.
async function stopped(meanwhile, how = ['stop', '-t', '60']) {
  const off = Date.now(); execFileSync('docker', [...how, t.CONTAINER], { stdio: 'ignore' });
  await meanwhile();
  const told = Date.now(); execFileSync('docker', ['start', t.CONTAINER], { stdio: 'ignore' });
  await t.until('the gateway running', async () => { const r = await fetch(`${t.URL}/StatusPing`).catch(() => null); return r && /"RUNNING"/.test(await r.text()); }, 180000);
  return { off, told, ran: Date.now() };
}
// What line 2's own counter adds up to while the gateway runs: the hand count the rows are held against.
const plc = { made: 0, at: null };
const look = async () => { const n = Number(await tag(`${L}/Plc/ProductionCounter`)); if (plc.at !== null) plc.made += n >= plc.at ? n - plc.at : n; plc.at = n; return plc.made; };
const beside = (got, want, short, what) => ok(got >= want - short && got <= want + 4, `${what}: ${got}, and ${want} counted by hand`);
// The simulator stops a line now and then, for minutes at times. Here they all run, so that there is something to count.
const began = new Date().toISOString();
const running = setInterval(() => ask({ write: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`${t.TAGS}OEE/Demo/Line ${n}/Plc/State`, 1])) }).catch(() => {}), 3000);
running.unref();
const serial = { serial: true, across: true };
let cut; let cutHours; let back; let first; let end;

test('a shift runs up to the stop, with its rate changed on the way', async ({ page, go }) => {
  ok(Date.now() < at(-6), `too late: the gateway is ${Math.round((MIDNIGHT - Date.now()) / 60000)} min from midnight`);
  // Shift 1 until midnight, shift 2 for the five minutes after it, shift 3 off.
  await t.addRates([['Slow', 'units', 7.5, 'minute']]);
  await ask({ write: { [`${t.TAGS}${L}/Schedule/3/ShiftEnabled`]: false } });
  await roster(2, 0, 5); await roster(1, 2355, 0);
  // On line 3 shift 1 is the only one, all day but for the minute after midnight: it is followed by itself.
  await roster(1, 1, 0, 'Line 3');
  await becomes('the row of shift 1, begun at 23:55', async () => (await shifts()).map((r) => [r.shift, r.shift_start, r.shift_end]), [[1, at(-5), null]], at(-5) - Date.now() + 30000);
  await t.setRate(page, go, LINE, 'Slow: 7.5 units /minute', 7.5);
  await becomes('both rates in its row', async () => String((await shifts())[0].shift_rates).split(',').map(Number), [15, 7.5]);
  // The rows in progress are brought up to date on the minute, so the one at 23:59 is the last before the stop.
  await wait(at(-1, -5));
  const before = await tag(`${L}/ShiftOee/ProductionCount`);
  await wait(at(-1, 15));
  [cut] = await shifts(); cutHours = await hours(at(-60));
  const after = await tag(`${L}/ShiftOee/ProductionCount`);
  ok(before > 10 && cut.shift_production_count >= before && cut.shift_production_count <= after, `its row has ${cut.shift_production_count} units; ${before} were counted just before 23:59, ${after} just after`);
  same([cut.shift, cut.shift_start, cut.shift_end, String(cut.shift_rates).split(',').map(Number)], [1, at(-5), null, [15, 7.5]], 'the shift in progress');
  same(cutHours.length, 7, 'rows for the hour in progress');
  ok(cutHours.every((r) => r.hour_production_count > 0 && r.hour_seconds_running > 60), `figures of the hour in progress: ${JSON.stringify(cutHours)}`);
  back = await stopped(async () => {
    ok(Date.now() < at(0), 'the gateway stopped only after midnight');
    await wait(at(0, 45));
  });
  await look();
}, serial);

test('back after the end of the shift, its row is closed at the last moment it was counted, with its own figures', async () => {
  const over = async () => { const [r] = await shifts(); return [Math.abs(r.shift_end - at(-1)) < 15000, { ...r, shift_end: null }]; };
  await becomes('the shift that was cut off', over, [true, cut], back.ran - Date.now() + 75000);
  [cut] = await shifts();
  same(await hours(at(-60)), cutHours, 'the hour that was cut off');
}, serial);

test('the shift and the hour the gateway came back in have rows of their own within a minute', async () => {
  await becomes('a row for shift 2', async () => (await shifts()).map((r) => [r.shift, r.shift_start, !!r.shift_end]), [[1, at(-5), true], [2, at(0), false]], back.ran - Date.now() + 75000);
  await becomes('a row of the first hour for each line', async () => (await hours(at(0))).length, 7, back.ran - Date.now() + 75000);
  await becomes('on line 3, whose shift is followed by one of the same name, the old row closed and a new one', async () => (await shifts('Line 3', at(-180))).map((r) => [r.shift, r.shift_start >= at(1), Math.abs(r.shift_end - at(-1)) < 15000]), [[1, false, true], [1, true, false]], back.ran - Date.now() + 75000);
  await becomes('units counted in shift 2, and in the hour', async () => [(await shifts())[1].shift_production_count > 0, (await hours(at(0))).every((r) => r.hour_production_count > 0)], [true, true], 130000);
}, serial);

test('the next shift of the same name has its own row, and leaves the one that was cut off', async () => {
  await roster(1, 5, 15);
  await becomes('shift 2 closed, and shift 1 begun', async () => (await shifts()).map((r) => [r.shift, r.shift_start, !!r.shift_end]), [[1, at(-5), true], [2, at(0), true], [1, at(5), false]], at(5) - Date.now() + 60000);
  await look(); first = plc.made;
  same((await shifts())[0], cut, 'the shift that was cut off');
  same(await hours(at(-60)), cutHours, 'the hour that was cut off');
}, serial);

test('a stop and a kill in the middle of a shift, an hour and a day: each goes on, with nothing made up for the time off', async () => {
  const up = [0, 0]; let from = at(5);
  for (const [min, how] of [[8, ['stop', '-t', '60']], [11, ['kill']]]) {
    while (Date.now() < at(min, 8)) { await look(); await wait(Math.min(Date.now() + 5000, at(min, 8))); }
    await look();
    const row = (await shifts())[2]; const was = (await hours(at(0)));
    ok(row.shift_seconds_elapsed > 150, `before the ${how[0]}: ${JSON.stringify(row)}`);
    // The simulator makes a unit or none at each step, by chance, so what there should be is the PLC's own count and not a number.
    beside(row.shift_production_count, plc.made - first, how[0] === 'kill' ? 7 : 4, `the shift before the ${how[0]}`);
    const { off, told, ran } = await stopped(async () => {}, how);
    up[0] += off - from; up[1] += off - from; from = told; up[1] -= ran - told;
    plc.at = null; await look();
    if (how[0] === 'kill') {
      // The PLC starts again from nothing as well. Where that meets the start of the line, two tag scripts each allow for it, and
      // leave the start of the count below zero by what the counter had: here that is made sure of.
      const had = plc.at;
      await ask({ write: { [`${t.TAGS}${L}/Plc/ProductionCounter`]: 0, [`${t.TAGS}${L}/Plc/RejectCounter`]: 0 } });
      plc.at = Number(await tag(`${L}/Plc/ProductionCounter`)); plc.made += plc.at;
      await new Promise((r) => setTimeout(r, 2000));
      await ask({ write: Object.fromEntries(['Hour', 'Shift', 'Day'].map((iv) => [`${t.TAGS}${L}/${iv}Oee/StartCounter`, -had])) });
    }
    await becomes(`the rows after the ${how[0]}`, async () => { await look(); const r = (await shifts())[2]; return [r.shift_start, r.shift_end, r.start_production_count, r.shift_rates, r.shift_seconds_elapsed > row.shift_seconds_elapsed]; }, [row.shift_start, null, row.start_production_count, row.shift_rates, true], 130000);
    (await hours(at(0))).forEach((r, i) => ok(r.hour_production_count >= was[i].hour_production_count && r.hour_seconds_running >= was[i].hour_seconds_running, `${r.line_name}: ${JSON.stringify(r)} after ${JSON.stringify(was[i])}`));
  }
  while (Date.now() < at(14, 40)) { await look(); await wait(Date.now() + 5000); }
  const shown = async (iv) => { const [made, run, elapsed] = (await ask({ read: ['ProductionCount', 'RunSeconds', 'SecondsElapsed'].map((x) => `${t.TAGS}${L}/${iv}Oee/${x}`) })).map((r) => Number(r.value)); return { made, run, elapsed }; };
  // The seconds between the last minute and a stop are in no row: eight each time, and what the stop itself takes.
  beside((await shown('Shift')).made, await look() - first, 6, 'the shift on Line View');
  beside((await shown('Hour')).made, await look(), 10, 'the hour on Line View');
  beside((await shown('Day')).made, await look(), 10, 'the day on Line View');
  while (Date.now() < at(14, 58)) { await look(); await wait(Date.now() + 2000); }
  const made = await look() - first; up[0] += at(15) - from; up[1] += at(15) - from;
  const all = await becomes('shift 1 closed', shifts, (r) => r.length >= 3 && r[2].shift_end, at(15) - Date.now() + 60000);
  end = all[2];
  ok(Math.abs(end.shift_end - at(15)) < 30000, `its end is ${new Date(end.shift_end).toISOString()}`);
  beside(end.shift_production_count, made, 6, 'the row of the shift');
  const [most, least] = up.map((ms) => ms / 1000);
  ok(end.shift_seconds_elapsed <= most + 5 && end.shift_seconds_elapsed >= least - 45, `${end.shift_seconds_elapsed} s of a shift in which the gateway ran ${least} to ${most}`);
  ok(end.shift_running_seconds <= end.shift_seconds_elapsed && end.shift_running_seconds >= end.shift_seconds_elapsed - 30, `${end.shift_running_seconds} s running of ${end.shift_seconds_elapsed}`);
  same(all[0], cut, 'the shift that was cut off');
  same(await hours(at(-60)), cutHours, 'the hour that was cut off');
  same([...new Set((await hours(at(-60))).map((r) => day(r.hour_timestamp)))], [day(at(-60))], 'the day it counts for');
}, serial);

test('Production Summary shows the shift, the hour and the day that went on', async ({ page, go }) => {
  await go('OEE', '/production-summary');
  const drops = page.locator('.ia_dropdown:visible');
  await t.button(page, 'Line').click();
  await t.choose(page, drops.nth(2), LINE);
  // The browser is in another time zone than the gateway: the days picked reach past the gateway's own on both sides, and
  // the table gives its times in the browser's.
  const input = (n) => page.locator('.ia_dateTimeInputComponent:visible input').nth(n);
  const here = (ms, back) => { const d = new Date(ms); d.setDate(d.getDate() + back); return d; };
  await t.pickDay(page, input(1), here(at(0), 1)); await t.pickDay(page, input(0), here(at(0), 0));
  const pad = (n) => String(n).padStart(2, '0');
  const date = (ms) => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const time = (ms) => { const d = new Date(ms); return `${date(ms)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`; };
  const made = async (start) => { const m = (await page.locator('.ia_table:visible').first().innerText()).replace(/\s+/g, ' ').match(new RegExp(`${start} ([\\d,.]+) `)); return m && Number(m[1].replace(/,/g, '')); };
  await t.choose(page, drops.nth(1), 'Shift');
  await becomes('the shift', () => made(time(at(5))), Math.round(end.shift_production_count));
  await t.choose(page, drops.nth(1), 'Hour');
  await becomes('the hour', () => made(time(at(0))), (v) => v >= plc.made - 10 && v < plc.made + 60);
  await t.choose(page, drops.nth(1), 'Day');
  await becomes('the day', () => made(date(at(0))), (v) => v >= plc.made - 10 && v < plc.made + 60);
}, { ...serial, size: { width: 1366, height: 1800 } });

test('no script failed on the way', async () => {
  // From the start of this suite: the tags are made by the one before, which has a check of its own.
  const log = execFileSync('sh', ['-c', `docker logs --since ${began} ${t.CONTAINER} 2>&1`], { encoding: 'utf8', maxBuffer: 1 << 28 });
  // While it stops, Ignition takes the tags away under the tag scripts that are still running, and logs each.
  // While it stops, Ignition takes the tags away under the tag scripts that are still running. Two scripts of the tag type, the
  // same as in v3.4.1, then read nothing and fail on it: the start of an interval, and the second that is added. What they
  // would have written goes with the tags. Nothing else may fail, then or at any other time.
  const lines = []; let stops = 0; let stopping = false;
  for (const l of log.split('\n')) {
    if (/TERM trapped/.test(l)) { stopping = true; stops++; }
    if (!stopping || (/ E \[/.test(l) && !/Oee\/(Enabled|SecondsElapsed), valueChanged\) Error executing tag event script/.test(l))) lines.push(l);
    if (/Wrapper Stopped/.test(l)) stopping = false;
  }
  same(stops, 2, 'stops in the log, and one kill');
  same(lines.filter((l) => /Error executing|Error browsing|Traceback|failed to execute/i.test(l) && !/setup/.test(l)).slice(0, 5), [], 'log lines');
}, serial);

t.run();
