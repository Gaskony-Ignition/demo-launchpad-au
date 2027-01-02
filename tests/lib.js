// The test runner and the helpers every suite uses. A test drives the real page and then reads the outcome where it
// lands: a tag, a database row (a file on Edge) or the page's own state.
//
//   node tests/<suite>.js [--only <text>]      LP_URL (default http://localhost:8091), LP_EDITION standard|edge
// tests/run.sh starts the gateway, installs the zips and runs the suites in order.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const gw = require('../tools/lib/gateway');

const URL = (process.env.LP_URL || 'http://localhost:8091').replace(/\/+$/, '');
const EDGE = process.env.LP_EDITION === 'edge';
const CONTAINER = process.env.LP_CONTAINER || 'launchpad-install-test-8091';
const AUTH = 'Basic ' + Buffer.from('admin:password').toString('base64');
const TAGS = EDGE ? '[edge]' : '[Launchpad]';
const project = (name) => (EDGE ? 'Edge' : name);
const tests = [];

// test(name, fn, {serial: true}): serial tests run one at a time, after the others. {before: true}: runs before the
// probe is on the gateway. {across: true}: may run across midnight; the others take the day's date once, so they start after it.
const test = (name, fn, opts = {}) => tests.push({ name, fn, ...opts });

async function http(route, opts = {}) {
  const r = await fetch(URL + route, { ...opts, headers: { Authorization: AUTH, ...(opts.headers || {}) } });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { status: r.status, text, json };
}

async function ask(question) {
  const r = await http(`/system/webdev/${project('LpProbe')}/probe`,
    { method: 'POST', body: JSON.stringify(question), headers: { 'Content-Type': 'application/json' } });
  if (!r.json || !r.json.ok) throw new Error(`probe ${JSON.stringify(question).slice(0, 120)}: ${r.json ? r.json.error : r.text.slice(0, 200)}`);
  return r.json.out;
}
const tag = async (p) => (await ask({ read: [TAGS + p] }))[0].value;
// Units counted by all seven lines. The simulator stops any one line for minutes at a time, on purpose.
const counted = async () => (await ask({ read: [1, 2, 3, 4, 5, 6, 7].map((n) => `${TAGS}OEE/Demo/Line ${n}/Plc/ProductionCounter`) })).reduce((n, r) => n + r.value, 0);
const setTag = (p, value) => ask({ write: { [TAGS + p]: value } });
const sql = (db, text, args = []) => ask({ sql: text, args, db });
const route = (proj, action, extra = '') => http(`/system/webdev/${project(proj)}/${proj === 'OEE' ? 'lp_init' : 'kpi_init'}?action=${action}${extra}`);
// A file of the Edge store, as rows.
const stored = (file) => JSON.parse(execFileSync('docker', ['exec', CONTAINER, 'cat', `/usr/local/bin/ignition/data/${file}`], { encoding: 'utf8' }));

// The date so many days ago, as the store names its files.
const isoDay = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const hasStored = (file) => { try { stored(file); return true; } catch (e) { return false; } };
// Every row of an Edge store's day files.
const storedDays = (table) => execFileSync('docker', ['exec', CONTAINER, 'sh', '-c', `cd ${DATA}/launchpad-oee/${table} && for f in *.json; do cat "$f"; printf '\\036'; done`], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\x1e').filter((x) => x.trim()).flatMap((x) => JSON.parse(x));

const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };
// Wait for a reading to reach a value; the failure says what it was instead.
async function becomes(what, read, want, ms = 20000) {
  const good = typeof want === 'function' ? want : (v) => JSON.stringify(v) === JSON.stringify(want);
  let last;
  try { return await gw.until(what, async () => { last = await read(); return good(last) ? { last } : null; }, ms).then((r) => r.last); }
  catch (e) { throw new Error(`${what}: still ${JSON.stringify(last)}${typeof want === 'function' ? '' : ', want ' + JSON.stringify(want)}`); }
}

// What a user sets on OEE's Settings page: a shift moved, a shift switched off, a line with every shift off, a rate, a multiplier.
const OWN = { 'Line 4/Schedule/2/StartTime': [630, 600], 'Line 4/Schedule/1/StopTime': [630, 600], 'Line 5/Schedule/3/ShiftEnabled': [false, true], 'Line 6/Schedule/1/ShiftEnabled': [false, true],
  'Line 6/Schedule/2/ShiftEnabled': [false, true], 'Line 6/Schedule/3/ShiftEnabled': [false, true], 'Line 3/Config/TargetRate': [12, 15], 'Line 3/Config/OutfeedFactor': [2, 1] };
const own = (leaf) => `${TAGS}OEE/Demo/${leaf}`;
const ownSettings = {
  make: () => ask({ write: Object.fromEntries(Object.entries(OWN).map(([leaf, [mine]]) => [own(leaf), mine])) }),
  undo: () => ask({ write: Object.fromEntries(Object.entries(OWN).map(([leaf, [, stock]]) => [own(leaf), stock])) }),
  check: async (when) => same(Object.fromEntries((await ask({ read: Object.keys(OWN).map(own) })).map((r, i) => [Object.keys(OWN)[i], r.value])), Object.fromEntries(Object.entries(OWN).map(([leaf, [mine]]) => [leaf, mine])), `the user's settings ${when}`),
};

const DATA = '/usr/local/bin/ignition/data';
// Change a file of the Edge store.
const editStore = (file, change) => { const rows = stored(file); const now = change(rows) || rows; execFileSync('docker', ['exec', '-i', '-u', 'ignition', CONTAINER, 'sh', '-c', `cat > ${DATA}/${file}`], { input: JSON.stringify(now) }); };
// Put rates in the project's list, or take them out, behind its back: [name, unit, rate, interval].
const addRates = async (rows) => {
  if (EDGE) return editStore('launchpad-oee/rate.json', (all) => { all.push(...rows.map(([rate_name, uom, target_rate, interval]) => ({ rate_name, uom, target_rate, interval }))); });
  for (const r of rows) await ask({ update: 'INSERT INTO ex_launchpad_oee_rate (rate_name, uom, target_rate, interval) VALUES (?, ?, ?, ?)', args: r, db: 'OEE' });
};
const dropRates = async (names) => {
  if (EDGE) return editStore('launchpad-oee/rate.json', (all) => all.filter((r) => !names.includes(r.rate_name)));
  for (const n of names) await ask({ update: 'DELETE FROM ex_launchpad_oee_rate WHERE rate_name = ?', args: [n], db: 'OEE' });
};
// Give a line's hours of one day, from midnight, the figures given: {target_rate, hour_production_count, hour_reject_count}.
const setHours = async (line, midnight, figures) => {
  const at = (h) => new Date(midnight).setHours(h, 0, 0, 0);
  const had = [];
  if (EDGE) {
    const d = new Date(midnight); const file = `launchpad-oee/hour/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    editStore(file, (rows) => { figures.forEach((f, h) => { const r = rows.find((x) => x.line_name === line && x.hour_timestamp === at(h)); had.push(Object.fromEntries(Object.keys(f).map((k) => [k, r[k]]))); Object.assign(r, f); }); });
  } else for (const [h, f] of figures.entries()) {
    const keys = Object.keys(f);
    const [row] = await sql('OEE', `SELECT ${keys.map((k) => `CAST(${k} AS REAL)`).join(', ')} FROM ex_launchpad_oee_hour WHERE line_name = ? AND hour_timestamp = ?`, [line, at(h)]);
    had.push(Object.fromEntries(keys.map((k, i) => [k, row[i]])));
    await ask({ update: `UPDATE ex_launchpad_oee_hour SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE line_name = ? AND hour_timestamp = ?`, args: [...Object.values(f), line, at(h)], db: 'OEE' });
  }
  return had;
};
// Choose an option of a Perspective dropdown the way a user does.
async function choose(page, dropdown, option) {
  await dropdown.click();
  const item = page.locator('.ia_dropdown__option').filter({ hasText: new RegExp('^' + option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first();
  await item.click();
  await item.waitFor({ state: 'hidden' });
}
// Give the three shifts of a line that begin on one day, seeded at 06:00, 14:00 and 22:00, the figures given, by column.
const setShifts = async (line, midnight, figures) => {
  const starts = [6, 14, 22].map((h) => new Date(midnight).setHours(h, 0, 0, 0)); const had = [];
  for (const [i, start] of starts.entries()) {
    if (EDGE) {
      const d = new Date(start); const file = `launchpad-oee/shift/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
      editStore(file, (rows) => { const r = rows.find((x) => x.line_name === line && x.shift_start === start); had.push(Object.fromEntries(Object.keys(figures[i]).map((k) => [k, r[k]]))); Object.assign(r, figures[i]); });
    } else {
      const keys = Object.keys(figures[i]);
      const [row] = await sql('OEE', `SELECT ${keys.map((k) => `CAST(${k} AS REAL)`).join(', ')} FROM ex_launchpad_oee_shift WHERE line_name = ? AND shift_start = ?`, [line, start]);
      had.push(Object.fromEntries(keys.map((k, n) => [k, row[n]])));
      await ask({ update: `UPDATE ex_launchpad_oee_shift SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE line_name = ? AND shift_start = ?`, args: [...Object.values(figures[i]), line, start], db: 'OEE' });
    }
  }
  return had;
};
// Put a line on a rate the way a user does: Settings, the line, Line Rates, the rate as the dropdown words it, Set.
async function setRate(page, go, line, rate, perMinute) {
  await go('OEE', '/settings');
  await choose(page, page.locator('.ia_dropdown:visible').nth(1), line);
  await button(page, 'Line Rates...').click();
  const box = page.locator('.ia_popup').last();
  await choose(page, box.locator('.ia_dropdown'), rate);
  await button(box, 'Set').click();
  await becomes(`${line} at the rate`, () => tag(`OEE/Demo/${line}/Config/TargetRate`), perMinute);
}
// Pick a day in a Perspective date input's calendar.
async function pickDay(page, input, date) {
  await input.click();
  const cal = page.locator('.ia_dateTimePicker:visible');
  await cal.locator('select').nth(1).selectOption({ label: String(date.getFullYear()) });
  await cal.locator('select').nth(0).selectOption({ index: date.getMonth() });
  await cal.locator('.iaDayTile:not(.filler)').getByText(String(date.getDate()), { exact: true }).click();
  await page.keyboard.press('Escape');
}
// One step at a time, as a person works: each waits until the gateway has answered what the page sent it before. Two things
// sent within some 20 ms of each other, as only a test can, now and then leave Ignition's answer to the second unsent until
// the session does something else, and the browser holds every later click until then. A view that is being drawn sends on
// its own a few ms after an answer, so the page has to have been quiet for a moment as well.
function watchAnswers(page) {
  const a = page.answers = { sent: 0, had: new Set(), last: 0 };
  page.on('websocket', (ws) => {
    Object.assign(a, { sent: 0, had: new Set() });
    ws.on('framesent', (f) => { const m = /^sync:\{"sync":(\d+)/.exec(String(f.payload)); if (m) a.sent = Number(m[1]); a.last = Date.now(); });
    ws.on('framereceived', (f) => { const m = /"sync":\[([\d,]+)\]/.exec(String(f.payload)); if (m) { m[1].split(',').forEach((n) => a.had.add(Number(n))); a.last = Date.now(); } });
  });
  const answered = async () => { for (const end = Date.now() + 2000; ((a.sent && !a.had.has(a.sent)) || Date.now() - a.last < 60) && Date.now() < end;) await new Promise((r) => setTimeout(r, 5)); };
  const paced = (o, names) => { for (const n of names) { const was = o[n]; o[n] = async function (...args) { await (this.page ? this.page().paceAnswers : answered)?.(); return was.apply(this, args); }; } };
  page.paceAnswers = answered;
  paced(page.mouse, ['down', 'click']); paced(page.keyboard, ['press', 'type']);
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (!proto.paced) { proto.paced = true; paced(proto, ['click', 'dblclick', 'fill', 'focus', 'blur', 'press', 'pressSequentially']); }
}
const fill = async (page, field, value) => { await field.fill(value); await field.blur(); };
// A numeric entry field takes typing only after a double click.
async function type(page, field, value) {
  await field.dblclick();
  await page.keyboard.press('Control+A'); await page.keyboard.type(String(value)); await page.keyboard.press('Enter');
}
// Which buttons of a set are painted in the accent and not in a grey: what a user sees as chosen.
const chosen = (page, names) => page.evaluate((all) => {
  const paint = (name) => { const b = [...document.querySelectorAll('button')].find((e) => e.checkVisibility() && e.innerText.trim() === name); return b && getComputedStyle(b).backgroundColor; };
  const accent = (c) => { const v = (c || '').match(/[\d.]+/g); if (!v) return false; const [r, g, b] = v.map(Number); return Math.max(r, g, b) - Math.min(r, g, b) > (/^rgb/.test(c) ? 60 : 0.24); };
  return all.filter((n) => accent(paint(n)));
}, names);
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function run() {
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
  const shots = process.env.LP_SHOTS || path.join(require('os').tmpdir(), 'lp-shots');
  fs.mkdirSync(shots, { recursive: true });
  const browser = await gw.chromium.launch();
  let bad = 0;
  const one = async (t) => {
    const midnight = new Date().setHours(24, 0, 0, 0) - Date.now();
    if (midnight < 90000 && !t.across && !t.before) await new Promise((r) => setTimeout(r, midnight + 1000));
    const ctx = await browser.newContext({ viewport: t.size || { width: 1366, height: 640 }, userAgent: gw.UA, locale: 'en-AU', acceptDownloads: true });
    ctx.on('page', watchAnswers);
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const failed = [];  // a request the page makes on its own shows only in the browser's console
    ctx.on('response', (r) => { if (r.status() === 500) { failed.push(r.url()); if (process.env.LP_DBG) console.log(new Date().toISOString(), page.url(), r.url()); } });
    const started = Date.now();
    const go = (proj, r, ms) => gw.openPage(page, URL, project(proj), r, ms);
    try {
      // Edge allows a session or two and keeps a closed browser's for a minute, so the last test's is ended here.
      if (EDGE && !t.before) await gw.until('no session open', async () => (await ask({ closeSessions: true })) === 0);
      await t.fn({ page, ctx, go });
      same(failed, [], 'requests the gateway answered with an error');
      console.log(`ok    ${t.name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    } catch (e) {
      bad++;
      const file = path.join(shots, t.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 80) + '.png');
      // The test's own page, and under -2, -3 any other it opened.
      for (const [i, p] of ctx.pages().entries()) await p.screenshot({ path: i ? file.replace('.png', `-${i + 1}.png`) : file }).catch(() => {});
      console.log(`FAIL  ${t.name}\n      ${e.message.split('\n').slice(0, 4).join('\n      ')}\n      ${file}`);
    }
    await ctx.close();
  };
  // An Edge gateway holds one project: LP_ONE names it, and a test that names the other has nothing to run on.
  const other = { OEE: 'KPI', KPI: 'OEE' }[process.env.LP_ONE];
  const mine = tests.filter((t) => t.name.includes(only) && !(other && t.name.includes(other)));
  // The gateway keeps a closed browser's session for a minute; the suite before this one leaves dozens.
  if (!mine.some((t) => t.before)) await ask({ closeSessions: true });
  const queue = mine.filter((t) => !t.serial && !EDGE);
  // Edge allows one Perspective session at a time, so every test there is serial.
  await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) await one(t); }));
  for (const t of mine.filter((x) => x.serial || EDGE)) await one(t);
  await browser.close();
  console.log(`${path.basename(process.argv[1])}: ${mine.length - bad} of ${mine.length} passed`);
  process.exit(bad || !mine.length ? 1 : 0);
}

module.exports = { ...gw, URL, EDGE, CONTAINER, TAGS, project, test, run, http, ask, tag, setTag, counted, sql, route, stored, hasStored, storedDays, editStore, addRates, dropRates, setHours, setShifts, isoDay, same, ok, becomes, choose, pickDay, type, fill, watchAnswers, setRate, button, chosen, ownSettings };
