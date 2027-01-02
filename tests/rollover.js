// OEE across a midnight: the self-heal schedule, a shift change, the hour and day rollover and the nightly purge.
//
//   tests/run.sh standard <zips> install rollover      sets LP_TIMEZONE so the gateway's midnight is minutes away
const { execFileSync } = require('child_process');
const t = require('./lib');
const { test, ok, same, becomes, tag, setTag, sql, ask, EDGE } = t;

const [, sign, hh, mm] = /^GMT([+-])(\d\d):(\d\d)$/.exec(process.env.LP_TIMEZONE || '') || [];
if (!sign) { console.log('LP_TIMEZONE is not set: run this through tests/run.sh'); process.exit(2); }
const OFFSET = (sign === '-' ? -1 : 1) * (Number(hh) * 60 + Number(mm)) * 60000;
const DAY = 86400000;
const MIDNIGHT = Math.ceil((Date.now() + OFFSET) / DAY) * DAY - OFFSET;  // the next one on the gateway
const at = (h, m) => MIDNIGHT - DAY + (h * 60 + m) * 60000;
const STORE = '/usr/local/bin/ignition/data/launchpad-oee';
const LINES = [1, 2, 3, 4, 5, 6, 7].map((n) => `Line ${n}`);
const day = (ms) => new Date(ms + OFFSET).toISOString().slice(0, 10);
const until = (ms) => ms - Date.now();  // time left to a moment on the gateway's clock

// Rows of the hour or shift table that began at `start`, by line.
async function rows(table, start, columns) {
  const key = table === 'hour' ? 'hour_timestamp' : 'shift_start';
  if (EDGE) {
    let all; try { all = t.stored(`launchpad-oee/${table}/${day(start)}.json`); } catch (e) { return []; }
    return all.filter((r) => Math.abs(r[key] - start) < 60000).map((r) => Object.fromEntries(columns.map((c) => [c, r[c] === undefined ? null : r[c]])));
  }
  return (await sql('OEE', `SELECT ${columns.join(', ')} FROM ex_launchpad_oee_${table} WHERE ${key} > ? AND ${key} < ?`, [start - 60000, start + 60000]))
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]])));
}
const lines = (rs) => rs.map((r) => r.line_name).sort();
const plant = { serial: true, across: true };
let planted = false;  // what the later tests put right was wrong to begin with

test('before: every line has a row for the hour and the shift in progress, and a wrong anchor and old rows are planted', async () => {
  ok(until(at(23, 55)) > 5000, `too late: the gateway is ${Math.round(until(MIDNIGHT) / 60000)} min from midnight`);
  await becomes('an hour row for each line', async () => lines(await rows('hour', at(23, 0), ['line_name'])), LINES);
  same(lines(await rows('shift', at(22, 0), ['line_name'])), LINES, 'lines with a row for the shift in progress, from its start');
  for (const l of LINES) { await setTag(`OEE/Demo/${l}/Schedule/1/StopTime`, 2358); await setTag(`OEE/Demo/${l}/Schedule/2/StartTime`, 2358); }
  await setTag('OEE/Demo/Line 3/DayOee/StartCounter', 9999999);
  await becomes('the wrong anchor', () => tag('OEE/Demo/Line 3/DayOee/StartCounter'), 9999999);
  for (const [table, key] of [['hour', 'hour_timestamp'], ['shift', 'shift_start']]) for (const back of [334, 336]) {
    const at = MIDNIGHT - back * DAY;
    if (EDGE) execFileSync('docker', ['exec', '-i', '-u', 'ignition', t.CONTAINER, 'sh', '-c', `cat > ${STORE}/${table}/${day(at)}.json`], { input: JSON.stringify([{ line_name: `${back} days`, tag_folder: 'old', [key]: at }]) });
    else await ask({ update: `INSERT INTO ex_launchpad_oee_${table} (line_name, tag_folder, ${key}) VALUES (?, 'old', ?)`, args: [`${back} days`, at], db: 'OEE' });
  }
  planted = true;
}, plant);

test('every minute: the self-heal puts a wrong anchor right', async () => {
  ok(planted, 'no wrong anchor was planted');
  // The day goes on from what its hours had, as they were recorded.
  const sum = async () => (EDGE ? t.stored(`launchpad-oee/hour/${day(at(0, 0))}.json`).filter((r) => r.line_name === 'Line 3').reduce((a, r) => a + r.hour_production_count, 0)
    : (await sql('OEE', "SELECT SUM(hour_production_count) FROM ex_launchpad_oee_hour WHERE line_name = 'Line 3' AND hour_timestamp >= ?", [at(0, 0)]))[0][0]);
  await becomes('the day at what its hours add up to', async () => Math.abs(await tag('OEE/Demo/Line 3/DayOee/ProductionCount') - await sum()) < 40, true, until(at(23, 55)) + 20000);
}, plant);

test('a shift change closes the row of the old shift and opens one for the new, on every line', async () => {
  await becomes('shift 2 on line 1', () => tag('OEE/Demo/Line 1/Schedule/CurrentShift'), (v) => String(v) === '2', until(at(23, 58)) + 30000);
  await becomes('a row for shift 2 on each line', async () => (await rows('shift', at(23, 58), ['line_name', 'shift'])).map((r) => `${r.line_name} ${r.shift}`).sort(), LINES.map((l) => `${l} 2`), 30000);
  const old = await rows('shift', at(22, 0), ['line_name', 'shift', 'shift_end', 'shift_production_count']);
  same(lines(old), LINES, 'lines with a row for shift 1');
  same(old.filter((r) => !r.shift_end || Math.abs(r.shift_end - at(23, 58)) > 60000), [], 'rows of shift 1 not closed at the change');
}, plant);

test('midnight closes the last hour with its production, opens the first, and starts the day again', async () => {
  await becomes('an hour row for each line after midnight', async () => lines(await rows('hour', MIDNIGHT, ['line_name'])), LINES, until(MIDNIGHT) + 30000);
  const last = await rows('hour', at(23, 0), ['line_name', 'hour_seconds_elapsed', 'hour_production_count', 'hour_oee', 'target_production_count']);
  same(lines(last), LINES, 'lines with one row for 23:00');
  same(last.filter((r) => !(r.hour_seconds_elapsed > 300 && r.hour_seconds_elapsed <= 3600 && r.hour_production_count > 0 && r.hour_oee > 0 && r.hour_oee <= 1)), [], 'rows of 23:00 without their figures');
  for (const l of LINES) ok(Math.abs(await tag(`OEE/Demo/${l}/DayOee/StartTime`) - MIDNIGHT) < 60000, `${l}: the day starts at midnight`);
  const made = async () => (await ask({ read: LINES.map((l) => `${t.TAGS}OEE/Demo/${l}/DayOee/ProductionCount`) })).map((r) => r.value);
  await becomes('the new day counting from nothing', made, (v) => v.some((n) => n > 0) && v.every((n) => n < 100), 60000);
}, plant);

test('the pages can read the live hours beside the seeded ones', async () => {
  const { json } = await t.route('OEE', 'stats');
  ok(json.ok && json.stats.hourlyRows > 160 && json.stats.perLine.length === 7, JSON.stringify(json).slice(0, 400));
}, plant);

test('midnight purges rows older than 335 days and keeps the rest', async () => {
  ok(planted, 'no old rows were planted');
  const left = async (table) => (EDGE
    ? execFileSync('docker', ['exec', t.CONTAINER, 'ls', `${STORE}/${table}`], { encoding: 'utf8' }).split('\n').filter((f) => f && f < day(MIDNIGHT - 300 * DAY)).flatMap((f) => t.stored(`launchpad-oee/${table}/${f}`))
    : sql('OEE', `SELECT line_name FROM ex_launchpad_oee_${table} WHERE tag_folder = 'old'`).then((r) => r.map((x) => ({ line_name: x[0] }))));
  for (const table of ['hour', 'shift']) {
    await becomes(`old rows left in ${table}`, async () => (await left(table)).map((r) => r.line_name), ['334 days'], until(MIDNIGHT) + 30000);
  }
}, plant);

test('no script failed on the way', async () => {
  const log = execFileSync('sh', ['-c', `docker logs ${t.CONTAINER} 2>&1`], { encoding: 'utf8', maxBuffer: 1 << 28 });
  same(log.split('\n').filter((l) => /Error processing tag value|Error executing|Traceback|failed to execute/i.test(l) && !/setup/.test(l)).slice(0, 5), [], 'log lines');
}, plant);

t.run();
