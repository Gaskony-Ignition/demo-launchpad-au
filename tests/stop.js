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
const SHIFT = ['shift', 'shift_start', 'shift_end', 'shift_production_count', 'shift_running_seconds', 'shift_rates', 'start_production_count'];
const HOUR = ['line_name', 'hour_timestamp', 'hour_production_count', 'hour_seconds_running', 'hour_oee'];
const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] === undefined ? null : r[c]]));

// The line's shift rows that began from 23:55 on, in order.
async function shifts() {
  const rows = EDGE ? t.storedDays('shift').filter((r) => r.line_name === LINE && r.shift_start >= at(-6)).map((r) => pick(r, SHIFT))
    : (await sql('OEE', `SELECT ${SHIFT.join(', ')} FROM ex_launchpad_oee_shift WHERE line_name = ? AND shift_start >= ?`, [LINE, at(-6)])).map((r) => Object.fromEntries(SHIFT.map((c, i) => [c, r[i]])));
  return rows.sort((a, b) => a.shift_start - b.shift_start).map((r) => ({ ...r, shift: Number(r.shift) }));
}
async function hours(start) {
  const rows = EDGE ? t.storedDays('hour').filter((r) => r.hour_timestamp === start).map((r) => pick(r, HOUR))
    : (await sql('OEE', `SELECT ${HOUR.join(', ')} FROM ex_launchpad_oee_hour WHERE hour_timestamp = ?`, [start])).map((r) => Object.fromEntries(HOUR.map((c, i) => [c, r[i]])));
  return rows.sort((a, b) => (a.line_name < b.line_name ? -1 : 1));
}
const roster = (n, start, stop) => ask({ write: { [`${t.TAGS}${L}/Schedule/${n}/StartTime`]: start, [`${t.TAGS}${L}/Schedule/${n}/StopTime`]: stop, [`${t.TAGS}${L}/Schedule/${n}/ShiftEnabled`]: true } });
const serial = { serial: true, across: true };
let cut; let cutHours; let made;

test('a shift runs up to the stop, with its rate changed on the way', async ({ page, go }) => {
  ok(Date.now() < at(-6), `too late: the gateway is ${Math.round((MIDNIGHT - Date.now()) / 60000)} min from midnight`);
  // Shift 1 until midnight, shift 2 for the five minutes after it, shift 3 off.
  await t.addRates([['Slow', 'units', 7.5, 'minute']]);
  await ask({ write: { [`${t.TAGS}${L}/Schedule/3/ShiftEnabled`]: false } });
  await roster(2, 0, 5); await roster(1, 2355, 0);
  await becomes('the row of shift 1, begun at 23:55', async () => (await shifts()).map((r) => [r.shift, r.shift_start, r.shift_end]), [[1, at(-5), null]], at(-5) - Date.now() + 30000);
  await t.setRate(page, go, LINE, 'Slow: 7.5 units /minute', 7.5);
  await becomes('both rates in its row', async () => String((await shifts())[0].shift_rates).split(',').map(Number), [15, 7.5]);
  await wait(at(-1, 20));
  made = await tag(`${L}/ShiftOee/ProductionCount`);
  ok(made > 10, `${made} units made in four minutes`);
  execFileSync('docker', ['stop', '-t', '60', t.CONTAINER], { stdio: 'ignore' });
  ok(Date.now() < at(0), 'the gateway stopped only after midnight');
}, serial);

test('back after the end of the shift, its row holds what was counted up to the stop, and no end', async () => {
  await wait(at(0, 15));
  execFileSync('docker', ['start', t.CONTAINER], { stdio: 'ignore' });
  await t.until('the gateway running', async () => { const r = await fetch(`${t.URL}/StatusPing`).catch(() => null); return r && /"RUNNING"/.test(await r.text()); }, 180000);
  await becomes('shift 2', () => tag(`${L}/Schedule/CurrentShift`).catch(() => null), (v) => Number(v) === 2, 60000);
  const rows = await shifts();
  [cut] = rows;
  same([cut.shift, cut.shift_start, cut.shift_end, String(cut.shift_rates).split(',').map(Number)], [1, at(-5), null, [15, 7.5]], 'the shift that was cut off');
  // Up to 20 s go by between the reading and the stop: 15 a minute is the most the line can make.
  ok(cut.shift_production_count >= made && cut.shift_production_count <= made + 8, `its row has ${cut.shift_production_count} units, ${made} were counted just before the stop`);
  cutHours = await hours(at(-60));
  same(cutHours.length, 7, 'rows for the hour that was cut off');
  ok(cutHours.every((r) => r.hour_production_count > 0 && r.hour_seconds_running > 60), `figures of the hour that was cut off: ${JSON.stringify(cutHours)}`);
}, serial);

test('the shift and the hour the gateway came back in get rows of their own', async () => {
  await becomes('a row for shift 2', async () => (await shifts()).map((r) => [r.shift, r.shift_start, r.shift_end]), [[1, at(-5), null], [2, at(0), null]], at(4) - Date.now());
  await becomes('a row of the first hour for each line', async () => (await hours(at(0))).length, 7, 60000);
  await becomes('units counted in shift 2, and in the hour', async () => [(await shifts())[1].shift_production_count > 0, (await hours(at(0))).every((r) => r.hour_production_count > 0)], [true, true], 130000);
}, serial);

test('the next shift of the same name closes its own row, and leaves the one that was cut off', async () => {
  await roster(1, 5, 7);
  await becomes('shift 2 closed, and shift 1 begun', async () => (await shifts()).map((r) => [r.shift, r.shift_start, !!r.shift_end]), [[1, at(-5), false], [2, at(0), true], [1, at(5), false]], at(5) - Date.now() + 60000);
  const again = await becomes('shift 1 closed', shifts, (r) => r.length >= 3 && r[2].shift_end, at(7) - Date.now() + 60000);
  ok(Math.abs(again[2].shift_end - at(7)) < 30000, `its end is ${new Date(again[2].shift_end).toISOString()}`);
  ok(again[2].shift_production_count > 0 && again[2].shift_production_count <= 34, `${again[2].shift_production_count} units in its two minutes`);
  same(again[0], cut, 'the shift that was cut off');
  same(await hours(at(-60)), cutHours, 'the hour that was cut off');
  same([...new Set((await hours(at(-60))).map((r) => day(r.hour_timestamp)))], [day(at(-60))], 'the day it counts for');
}, serial);

test('no script failed on the way', async () => {
  const log = execFileSync('sh', ['-c', `docker logs ${t.CONTAINER} 2>&1`], { encoding: 'utf8', maxBuffer: 1 << 28 });
  same(log.split('\n').filter((l) => /Error executing|Traceback|failed to execute/i.test(l) && !/setup/.test(l)).slice(0, 5), [], 'log lines');
}, serial);

t.run();
