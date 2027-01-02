// OEE: every control on its four pages and their popups.
const t = require('./lib');
const { test, ok, same, becomes, tag, setTag, sql, choose, type, fill, button } = t;

const drops = (page) => page.locator('.ia_dropdown:visible');
const box = (page) => page.locator('.ia_popup').last();

const shown = (page) => page.evaluate(() => document.body.innerText);
const card = (page, line) => page.locator('.psc-launchpad\\/oee\\/fit-lines > *').filter({ hasText: line }).first();
const num = (s) => Number(String(s).replace(/[^0-9.-]/g, ''));
// Rows as the screens should add them up: SQL on a gateway with a database, the day files on Edge.
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (back) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d; };
async function hours(line, from, to) {
  if (t.EDGE) {
    const out = [];
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) out.push(...t.stored(`launchpad-oee/hour/${fmt(d)}.json`));
    return out.filter((r) => r.line_name === line && r.hour_timestamp >= +from && r.hour_timestamp <= +to)
      .map((r) => ({ at: r.hour_timestamp, made: r.hour_production_count || 0 }));
  }
  const rows = await sql('OEE', 'SELECT hour_timestamp, hour_production_count FROM ex_launchpad_oee_hour WHERE line_name = ? AND hour_timestamp >= ? AND hour_timestamp <= ?', [line, +from, +to]);
  return rows.map((r) => ({ at: r[0], made: r[1] || 0 }));
}
const total = (rows) => Math.round(rows.reduce((n, r) => n + r.made, 0));

const HEADER = ['Overview', 'Line View', 'Production Summary', 'Settings'];
for (const [name, route, proof] of [['Overview', '/', 'Downtime'], ['Line View', '/line-view', 'Top Production'],
  ['Production Summary', '/production-summary', 'Reject Count'], ['Settings', '/settings', 'Gateway setup']]) {
  test(`header: ${name} button`, async ({ page, go }) => {
    await go('OEE', name === 'Overview' ? '/settings' : '/');
    await button(page, name).click();
    await page.locator(`:text("${proof}"):visible`).first().waitFor();
    ok(new URL(page.url()).pathname.replace(/\/$/, '').endsWith(`/${t.project('OEE')}${route}`.replace(/\/$/, '')), `the address is ${page.url()}`);
    await becomes(`${name} stands out as the current page`, () => t.chosen(page, HEADER), [name]);
  });
}

test('header: the current page stands out after going to one by its address and back by a button', async ({ page, go }) => {
  // The gateway still holds the first Overview then, and does not start it a second time.
  await go('OEE', '/');
  await go('OEE', '/settings');
  await becomes('Settings stands out', () => t.chosen(page, HEADER), ['Settings']);
  await button(page, 'Overview').click();
  await card(page, 'Line 7').waitFor();
  await becomes('Overview stands out', () => t.chosen(page, HEADER), ['Overview']);
});

test('header: the four icons of a narrow window, by click and by key', async ({ page, go }) => {
  await go('OEE', '/');
  const icons = page.locator('svg[class*="oee/header/icon-"]');
  await becomes('four icons', () => icons.count(), 4);
  for (const [i, route] of [[1, '/line-view'], [2, '/production-summary'], [3, '/settings']]) {
    await icons.nth(i).click();
    await becomes('the page the icon opens', () => new URL(page.url()).pathname, (p) => p.endsWith(route));
  }
  await icons.nth(0).focus();
  await page.keyboard.press('Enter');
  await becomes('the page Enter opens', () => new URL(page.url()).pathname, (p) => p.replace(/\/$/, '').endsWith('/' + t.project('OEE')));
}, { size: { width: 470, height: 800 } });

test('Overview: a line card opens that line, by click and by key', async ({ page, go }) => {
  await go('OEE', '/');
  await card(page, 'Line 3').click();
  await page.getByText('Top Production').waitFor();
  await becomes('the selected line', () => drops(page).first().innerText(), 'Line 3');
  await button(page, 'Overview').click();
  await card(page, 'Line 5').focus();
  await page.keyboard.press('Enter');
  await page.getByText('Top Production').waitFor();
  await becomes('the selected line', () => drops(page).first().innerText(), 'Line 5');
});

test('Overview: a note lands in its tag, and the pencil locks and unlocks it', async ({ page, go }) => {
  const before = await tag('OEE/Notepad');
  await go('OEE', '/');
  const note = page.locator('textarea:visible').first();
  const pencil = page.locator('.psc-launchpad\\/oee\\/fit-left > .view-parent svg').first();
  const text = `Belt changed ${Date.now()}`;
  await note.fill(text); await note.blur();
  await becomes('the tag', () => tag('OEE/Notepad'), text);
  await pencil.click();
  await becomes('the note locked', () => note.isDisabled(), true);
  await pencil.focus(); await page.keyboard.press('Enter');
  await becomes('the note unlocked by key', () => note.isEnabled(), true);
  await setTag('OEE/Notepad', before);
});

test('Overview: the realtime interval changes what the cards count', async ({ page, go }) => {
  // Three counts that cannot be mistaken for each other, whenever the gateway was set up. The hour's own stays as it is.
  const [start] = await t.ask({ read: [`${t.TAGS}OEE/Demo/Line 1/HourOee/StartCounter`] });
  for (const [folder, back] of [['ShiftOee', 90], ['DayOee', 180]]) await setTag(`OEE/Demo/Line 1/${folder}/StartCounter`, start.value - back);
  await go('OEE', '/');
  const made = async () => num((await card(page, 'Line 1').innerText()).match(/Units Produced\s+([\d,]+)/)[1]);
  for (const [option, folder] of [['Shift', 'ShiftOee'], ['Day', 'DayOee'], ['Hour', 'HourOee']]) {
    await choose(page, drops(page).first(), option);
    await becomes(`units produced this ${option.toLowerCase()}`, async () => Math.abs(await made() - await tag(`OEE/Demo/Line 1/${folder}/ProductionCount`)) <= 3, true);
  }
});

const au = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
function periods() {
  const n = new Date(); const at = (y, m, d) => new Date(y, m, d); const [Y, M, D] = [n.getFullYear(), n.getMonth(), n.getDate()];
  const sunday = D - n.getDay(); const q = M - (M % 3);
  return [['Yesterday', day(1), day(1)], ['This Week', at(Y, M, sunday), day(0)], ['Last Week', at(Y, M, sunday - 7), at(Y, M, sunday - 1)],
    ['This Month', at(Y, M, 1), day(0)], ['Last Month', at(Y, M - 1, 1), at(Y, M, 0)], ['Last 30 Days', day(30), day(0)],
    ['This Quarter', at(Y, q, 1), at(Y, q + 3, 0)], ['Last Quarter', at(Y, q - 3, 1), at(Y, q, 0)], ['Year To Date', at(Y, 0, 1), day(0)],
    ['Last 365 Days', day(365), day(0)]];
}
test('Overview: Historical adds up the stored hours of the period or the dates picked', async ({ page, go }) => {
  await go('OEE', '/');
  await becomes('Realtime stands out', () => t.chosen(page, ['Realtime', 'Historical']), ['Realtime']);
  await button(page, 'Historical').click();
  await becomes('Historical stands out', () => t.chosen(page, ['Realtime', 'Historical']), ['Historical']);
  const made = async () => num(((await card(page, 'Line 2').innerText()).match(/Units Produced\s+([\d,]+)/) || [])[1]);
  const want = async (from, to) => total(await hours('Line 2', day(from), new Date(+day(to - 1) - 1000)));
  const near = (n) => (v) => Math.abs(v - n) <= 1;
  await becomes('yesterday', made, near(await want(1, 1)));
  const dates = () => page.locator('.ia_dateTimeInputComponent:visible input').evaluateAll((e) => e.map((x) => x.value));
  for (const [period, from, to] of periods()) {
    await choose(page, drops(page).first(), period);
    await becomes(`${period}: the dates`, dates, [au(from), au(to)]);
  }
  await choose(page, drops(page).first(), 'Last 30 Days');
  const month = await want(30, 0);
  await becomes('thirty days and today so far', made, (n) => Math.abs(n - month) <= 60);
  await button(page, 'Realtime').click();
  await page.locator(':text("Interval"):visible').first().waitFor();
});

test('Overview and Production Summary: dates picked in the calendars set the range', async ({ page, go }) => {
  const input = (n) => page.locator('.ia_dateTimeInputComponent:visible input').nth(n);
  const want = total(await hours('Line 2', day(4), new Date(+day(1) - 1000)));  // four days ago to two days ago
  // The calendar closes when its field's date changes, so it is opened once the page's own dates are in.
  const ready = () => becomes("yesterday's dates in the fields", async () => [await input(0).inputValue(), await input(1).inputValue()], [au(day(1)), au(day(1))]);
  await go('OEE', '/');
  await button(page, 'Historical').click();
  await ready();
  await t.pickDay(page, input(0), day(4)); await t.pickDay(page, input(1), day(2));
  await becomes('Overview: units of the three days', async () => num(((await card(page, 'Line 2').innerText()).match(/Units Produced\s+([\d,]+)/) || [])[1]), (v) => Math.abs(v - want) <= 1);
  await go('OEE', '/production-summary');
  await ready();
  await t.pickDay(page, input(0), day(4)); await t.pickDay(page, input(1), day(2));
  await becomes('Production Summary: units of the three days', async () => (await table(page).innerText()).includes(thousands(want)), true);
});

test('Line View: the line dropdown shows that line, and Refresh reloads the list', async ({ page, go }) => {
  await go('OEE', '/line-view');
  const line = drops(page).first();
  await line.click();
  await becomes('the lines offered', () => page.locator('.ia_dropdown__option').allInnerTexts(), [1, 2, 3, 4, 5, 6, 7].map((n) => `Line ${n}`));
  await page.keyboard.press('Escape');
  const best = async (name) => {
    const end = new Date(); const rows = (await hours(name, new Date(+end - 24 * 3600e3), end)).sort((a, b) => b.made - a.made);
    return Math.round(rows[0].made).toLocaleString('en-AU');
  };
  for (const name of ['Line 4', 'Line 6']) {
    await choose(page, line, name);
    const want = await best(name);
    await becomes(`the best hour of ${name}`, async () => (await page.locator('.psc-launchpad\\/oee\\/fit-data').innerText()).includes(want), true);
  }
  await button(page, 'Refresh').click();
  await becomes('the first line again', () => line.innerText(), 'Line 1');
});

test('Line View: realtime intervals and history redraw the charts', async ({ page, go }) => {
  await go('OEE', '/line-view');
  const range = () => page.locator('.time-range-display').first().innerText();
  // In hours, not in dates: around midnight the last 24 hours that are complete fall on one date, and the chart prints it once.
  const span = async () => {
    const said = await range(); const all = (re) => [...said.matchAll(re)].map((x) => x.slice(1).map(Number));
    const days = all(/(\d\d)\/(\d\d)\/(\d{4})/g); const times = all(/(\d\d):(\d\d):\d\d/g);
    const at = (d, c) => new Date(d[2], d[1] - 1, d[0], c[0], c[1]);
    return days.length && times.length === 2 ? (at(days[days.length - 1], times[1]) - at(days[0], times[0])) / 3600e3 : said;
  };
  const ticks = () => page.locator('.ia_timeAxis:visible').first().locator('text').allTextContents();
  const clock = (v) => v.length > 3 && v.every((x) => /^\d\d:\d\d$/.test(x)); const dates = (v) => v.length > 3 && v.every((x) => /^\d\d\/\d\d$/.test(x));
  await becomes('hours across a day', span, (h) => h >= 20 && h <= 24);
  await becomes('hours on its axis', ticks, clock);
  await choose(page, drops(page).nth(1), 'Shift');
  await becomes('shifts across a week', span, (h) => h >= 5 * 24 && h <= 7 * 24);
  await choose(page, drops(page).nth(1), 'Day');
  await becomes('days across a month', span, (h) => h >= 26 * 24 && h <= 30 * 24);
  await becomes('dates on its axis', ticks, dates);
  await button(page, 'Historical').click();
  await becomes('yesterday', range, (s) => s.startsWith(au(day(1))));
  await becomes('hours on the axis of one day, though Realtime was left on Day', ticks, clock);
  await choose(page, drops(page).nth(1), 'Last 30 Days');
  await becomes('dates on the axis of a month', ticks, dates);
});

const table = (page) => page.locator('.ia_table:visible').first();
const thousands = (n) => n.toLocaleString('en-AU');
async function shifts(line, from, to) {
  const rows = t.EDGE ? t.stored(`launchpad-oee/shift/${fmt(from)}.json`).map((r) => [r.line_name, r.shift_start, r.shift_production_count])
    : await sql('OEE', 'SELECT line_name, shift_start, shift_production_count FROM ex_launchpad_oee_shift WHERE shift_start >= ? AND shift_start <= ? ORDER BY shift_start', [+from, +to]);
  return rows.filter((r) => r[0] === line && r[1] >= +from && r[1] <= +to).map((r) => Math.round(r[2]));
}

test('Production Summary: each period sets the dates', async ({ page, go }) => {
  await go('OEE', '/production-summary');
  const dates = () => page.locator('.ia_dateTimeInputComponent:visible input').evaluateAll((e) => e.map((x) => x.value));
  for (const [period, from, to] of periods()) {
    await choose(page, drops(page).first(), period);
    await becomes(`${period}: the dates`, dates, [au(from), au(to)]);
  }
});

test('Production Summary: Line Summary adds up the period for every line', async ({ page, go }) => {
  await go('OEE', '/production-summary');
  for (const line of ['Line 1', 'Line 7']) {
    const want = thousands(total(await hours(line, day(1), new Date(+day(0) - 1000))));
    await becomes(`${line} production`, async () => (await table(page).innerText()).includes(want), true);
  }
});

test('Production Summary: Line shows the chosen line by hour, shift and day', async ({ page, go }) => {
  await go('OEE', '/production-summary');
  await becomes('Line Summary stands out', () => t.chosen(page, ['Line Summary', 'Line']), ['Line Summary']);
  await button(page, 'Line').click();
  await becomes('Line stands out', () => t.chosen(page, ['Line Summary', 'Line']), ['Line']);
  await becomes('period, interval and line dropdowns', () => drops(page).count(), 3);
  await choose(page, drops(page).nth(2), 'Line 3');
  const end = new Date(+day(0) - 1000);
  const rows = await hours('Line 3', day(1), end);
  const has = (what, n) => becomes(what, async () => (await table(page).innerText()).includes(thousands(n)), true);
  await has('the day', total(rows));
  await choose(page, drops(page).nth(1), 'Shift');
  for (const n of await shifts('Line 3', day(1), end)) await has('each shift', n);
  await choose(page, drops(page).nth(1), 'Hour');
  await has('the first hour', Math.round(rows.sort((a, b) => a.at - b.at)[0].made));
  const d = day(1); const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  ok((await table(page).innerText()).includes(date), `no ${date} in the table: ${(await table(page).innerText()).slice(0, 200)}`);
  await button(page, 'Refresh').click();
  await becomes('Refresh: the first line again', () => drops(page).nth(2).innerText(), 'Line 1');
  await button(page, 'Line Summary').click();
  await becomes('the summary of all lines', async () => /Line 7/.test(await table(page).innerText()), true);
});

test('Settings: the shift schedule popup writes the roster tags of the chosen line', async ({ page, go }) => {
  await go('OEE', '/settings');
  await choose(page, drops(page).nth(1), 'Line 5');
  await button(page, 'Refresh').click();
  await becomes('Refresh: the first line again', () => drops(page).nth(1).innerText(), 'Line 1');
  await choose(page, drops(page).nth(1), 'Line 7');
  await button(page, 'Shift Schedule...').click();
  await page.getByText('Line 7 Shifts').waitFor();
  const base = 'OEE/Demo/Line 7/Schedule/3';
  const enabled = box(page).locator('.ia_checkbox').nth(2);
  const field = (n) => box(page).locator('input.ia_inputField').nth(8 + n);
  await becomes('the roster shown', async () => [await field(0).inputValue(), await field(2).inputValue()], ['14', '22']);
  await enabled.click();
  await becomes('shift 3 off', () => tag(`${base}/ShiftEnabled`), false);
  await enabled.click();
  await becomes('shift 3 on', () => tag(`${base}/ShiftEnabled`), true);
  for (const [n, value, leaf, want] of [[0, 15, 'StartTime', 1500], [1, 30, 'StartTime', 1530], [2, 21, 'StopTime', 2100], [3, 45, 'StopTime', 2145]]) {
    await type(page, field(n), value);
    await becomes(`shift 3 ${leaf}`, () => tag(`${base}/${leaf}`), want);
  }
  await t.ask({ write: { [`${t.TAGS}${base}/StartTime`]: 1400, [`${t.TAGS}${base}/StopTime`]: 2200 } });
  await page.locator('.ia_popup .close-icon, .ia_popup [class*="close" i]').first().click();
  await becomes('the popup closed', () => page.locator('.ia_popup').count(), 0);
});

const rates = async () => (t.EDGE ? t.stored('launchpad-oee/rate.json').map((r) => [r.rate_name, r.uom, r.target_rate, r.interval])
  : sql('OEE', 'SELECT rate_name, uom, CAST(target_rate AS REAL), interval FROM ex_launchpad_oee_rate ORDER BY rate_name'));

// The rates are one list for the whole project, so the two tests that change it run one after the other.
test('Settings: rates can be added, changed, set on a line and deleted', async ({ page, go }) => {
  await go('OEE', '/settings');
  await choose(page, drops(page).nth(1), 'Line 6');
  await button(page, 'Line Rates...').click();
  await button(page, 'Manage Rates').click();
  const row = (name) => page.locator('#popup-oee-manage-rates-popup .ia_table').getByText(name, { exact: true });
  await row('default').waitFor();
  await button(page, 'Add New Rate').click();
  await button(box(page), 'Save New Rate').waitFor();
  ok(!(await button(box(page), 'Delete').isVisible()), 'a rate that is not saved yet offers Delete');
  const input = (n) => box(page).locator('input.ia_inputField:visible').nth(n);
  await button(box(page), 'Cancel').click();
  await becomes('Cancel closes the form', () => button(box(page), 'Save New Rate').isVisible(), false);
  await button(page, 'Add New Rate').click();
  // Refused, with the reason: no name, blanks for a name, a name in use, a rate of nothing.
  const said = (what) => box(page).getByText(what, { exact: true }).waitFor();
  const before = await rates();
  await button(box(page), 'Save New Rate').click(); await said('Give the rate a name.');
  await fill(page, input(0), '   '); await button(box(page), 'Save New Rate').click(); await said('Give the rate a name.');
  await fill(page, input(0), 'default'); await button(box(page), 'Save New Rate').click(); await said('There is already a rate called default.');
  await fill(page, input(0), 'Fast'); await type(page, input(1), 0); await button(box(page), 'Save New Rate').click(); await said('The rate has to be above 0.');
  same(await rates(), before, 'the rates after four that were refused');
  await said('Ideal number of units per hour');
  await type(page, input(1), 1200);
  await fill(page, input(2), 'cartons');
  await button(box(page), 'Save New Rate').click();
  await becomes('the new rate stored', async () => (await rates()).find((r) => r[0] === 'Fast'), ['Fast', 'cartons', 1200, 'hour']);

  await page.locator('#popup-oee-manage-rates-popup [class*="close" i]').first().click();
  await choose(page, box(page).locator('.ia_dropdown'), 'Fast: 1200 cartons /hour');
  await button(box(page), 'Set').click();
  await becomes('the line running at 1200 an hour, which is 20 a minute', async () => [await tag('OEE/Demo/Line 6/Config/TargetRate'), await tag('OEE/Demo/Line 6/Config/RateName')], [20, 'Fast']);

  await button(page, 'Manage Rates').click();
  await row('Fast').click();
  await becomes('the rate in the form', () => input(1).inputValue(), (v) => num(v) === 1200);
  await fill(page, input(0), 'default'); await button(box(page), 'Save Changes').click(); await said('There is already a rate called default.');
  await fill(page, input(0), 'Fast');
  await type(page, input(1), 18);
  await choose(page, box(page).locator('.ia_dropdown'), '/minute');
  await said('Ideal number of units per minute');
  await button(box(page), 'Save Changes').click();
  await becomes('the change stored', async () => (await rates()).filter((r) => r[0] !== 'default'), [['Fast', 'cartons', 18, 'minute']]);
  await page.locator('#popup-oee-manage-rates-popup [class*="close" i]').first().click();

  await choose(page, box(page).locator('.ia_dropdown'), 'Fast: 18 cartons /minute');
  await button(box(page), 'Set').click();
  await becomes('the line running at the rate', async () => [await tag('OEE/Demo/Line 6/Config/TargetRate'), await tag('OEE/Demo/Line 6/Config/RateName')], [18, 'Fast']);
  for (const span of ['HourOee', 'DayOee', 'ShiftOee']) {
    await becomes(`${span}: production is counted at the new rate from here`, async () => (await tag(`OEE/Demo/Line 6/${span}/TargetRateHistory`)).pop().slice(0, 2), ['Fast', 18]);
  }

  // The rate the line is on already, changed: Set has to use the new figure, though the choice has not changed.
  await button(page, 'Manage Rates').click();
  await row('Fast').click();
  await becomes('the rate in the form again', () => input(1).inputValue(), (v) => num(v) === 18);
  await type(page, input(1), 24);
  await button(box(page), 'Save Changes').click();
  await becomes('the second change stored', async () => (await rates()).find((r) => r[0] === 'Fast'), ['Fast', 'cartons', 24, 'minute']);
  await page.locator('#popup-oee-manage-rates-popup [class*="close" i]').first().click();
  await button(box(page), 'Set').click();
  await becomes('the line running at the changed rate', () => tag('OEE/Demo/Line 6/Config/TargetRate'), 24);
  // The timer script writes the same histories once a second and can land on top of Set: do what it does.
  const spans = ['HourOee', 'DayOee', 'ShiftOee'];
  const running = () => Promise.all(spans.map(async (s) => (await tag(`OEE/Demo/Line 6/${s}/TargetRateHistory`)).pop()[1]));
  await becomes('every interval at the changed rate', running, [24, 24, 24]);
  await Promise.all(spans.map((s) => t.ask({ copy: [5, 6].map((l) => `${t.TAGS}OEE/Demo/Line ${l}/${s}/TargetRateHistory`) })));
  await becomes('every interval at it again after a write on top', running, [24, 24, 24]);

  await button(page, 'Manage Rates').click();
  await row('Fast').click();
  await button(box(page), 'Delete').click();
  await button(box(page), "No.  Don't Delete Anything.").click();
  ok((await rates()).some((r) => r[0] === 'Fast'), 'No deleted the rate');
  await button(box(page), 'Delete').click();
  await button(box(page), 'Yes.  Delete.').click();
  await becomes('the rate gone and the others kept', async () => (await rates()).map((r) => r[0]), ['default']);
  await t.ask({ write: { [`${t.TAGS}OEE/Demo/Line 6/Config/TargetRate`]: 15, [`${t.TAGS}OEE/Demo/Line 6/Config/RateName`]: 'Default' } });
}, { serial: true });

for (const [what, press] of [['deleted', 'Yes.  Delete.'], ['saved', 'Save Changes']]) {
  test(`Settings: a click on a rate just after another was ${what} changes only that one, and opens the form on the rate clicked`, async ({ page, go }) => {
    await t.addRates([['R1', 'units', 1, 'minute'], ['R2', 'units', 2, 'minute'], ['R3', 'units', 3, 'minute']]);
    try {
      await go('OEE', '/settings');
      await button(page, 'Line Rates...').click();
      await button(page, 'Manage Rates').click();
      const list = page.locator('#popup-oee-manage-rates-popup .ia_table');
      const input = (n) => box(page).locator('input.ia_inputField:visible').nth(n);
      const open = async () => (await button(box(page), 'Save Changes').isVisible() ? input(0).inputValue() : 'closed');
      await list.getByText('R1', { exact: true }).click();
      await becomes('the form on R1', open, 'R1');
      if (what === 'deleted') await button(box(page), 'Delete').click(); else await fill(page, input(2), 'boxes');
      await button(box(page), press).waitFor();
      // Both clicks reach the page at once, as they reach the gateway over a slow line.
      await button(box(page), press).evaluate((yes, rows) => {
        const row = [...document.querySelectorAll(rows)].find((e) => e.innerText.trim() === 'R2');
        yes.click(); row.click();
      }, '#popup-oee-manage-rates-popup .ia_table [role=gridcell], #popup-oee-manage-rates-popup .ia_table .tc, #popup-oee-manage-rates-popup .ia_table .content');
      const want = [['R1', 'boxes', 1, 'minute'], ['R2', 'units', 2, 'minute'], ['R3', 'units', 3, 'minute']].slice(what === 'deleted' ? 1 : 0);
      await becomes('the rates after it', async () => (await rates()).filter((r) => r[0] !== 'default'), want);
      await becomes('the form on R2, which was clicked', open, 'R2');
      await becomes('the list as it is now', async () => (/\bR1\b/.test(await list.innerText()) ? /\bboxes\b/.test(await list.innerText()) : 'gone'), what === 'deleted' ? 'gone' : true);
      same(await open(), 'R2', 'the form once the list was read again');
      same((await rates()).filter((r) => r[0] !== 'default'), want, 'the rates in the end');
    } finally {
      await t.dropRates(['R1', 'R2', 'R3']);
    }
  }, { serial: true });
}

// A column of numbers once took the type of its first row, so a decimal after a whole number lost its decimals: both orders.
for (const [order, decimal, whole] of [['after', 'Beta', 'Alpha'], ['before', 'Ampere', 'Bolt']]) {
  test(`Settings: a rate with decimals, listed ${order} a whole one, stays as typed when only its unit is changed`, async ({ page, go }) => {
    await go('OEE', '/settings');
    await button(page, 'Line Rates...').click();
    await button(page, 'Manage Rates').click();
    const list = page.locator('#popup-oee-manage-rates-popup .ia_table');
    await list.getByText('default', { exact: true }).waitFor();
    const input = (n) => box(page).locator('input.ia_inputField:visible').nth(n);
    try {
      for (const [name, rate, interval] of [[whole, 100, 'hour'], [decimal, 7.5, 'minute']]) {
        await button(page, 'Add New Rate').click();
        await fill(page, input(0), name);
        await type(page, input(1), rate);
        await choose(page, box(page).locator('.ia_dropdown'), `/${interval}`);
        await button(box(page), 'Save New Rate').click();
        await becomes(`${name} stored`, async () => (await rates()).find((r) => r[0] === name), [name, 'units', rate, interval]);
        await becomes('the form closed', () => button(box(page), 'Save New Rate').isVisible(), false);
      }
      const row = async (name) => ((await list.innerText()).replace(/\s+/g, ' ').match(new RegExp(`${name} ([\\d.,]+) `)) || [])[1];
      await becomes('both in the list as typed', async () => [await row(whole), await row(decimal)], ['100', '7.5']);
      await list.getByText(decimal, { exact: true }).click();
      await becomes('the rate in the form', () => input(1).inputValue(), '7.5');
      await fill(page, input(2), 'boxes');
      await button(box(page), 'Save Changes').click();
      await becomes('only the unit changed', async () => (await rates()).filter((r) => r[0] !== 'default').sort(), [[whole, 'units', 100, 'hour'], [decimal, 'boxes', 7.5, 'minute']].sort());
      await page.locator('#popup-oee-manage-rates-popup [class*="close" i]').first().click();
      await choose(page, box(page).locator('.ia_dropdown'), `${whole}: 100 units /hour`);
      await choose(page, box(page).locator('.ia_dropdown'), `${decimal}: 7.5 boxes /minute`);
      await button(box(page), 'Set').click();
      await becomes('the line at the rate', () => tag('OEE/Demo/Line 1/Config/TargetRate'), 7.5);
    } finally {
      await t.dropRates([whole, decimal]);
      await t.ask({ write: { [`${t.TAGS}OEE/Demo/Line 1/Config/TargetRate`]: 15, [`${t.TAGS}OEE/Demo/Line 1/Config/RateName`]: 'Default' } });
    }
  }, { serial: true });
}

test('Line View and Production Summary show figures with decimals, worked out by hand', async ({ page, go }) => {
  // Line 6, three days ago: four hours at 15 a minute that made 899 and rejected 1, twenty at 100 an hour that made 90.58 and rejected 2.53.
  // Made: 4 x 899 + 20 x 90.58 = 5407.6. Rejected: 4 x 1 + 20 x 2.53 = 54.6. Targets: 900 an hour, then 100.
  // By shift, that day: 5000 of 6000 with 15 rejects, then 90.58 of 100.55 with 2.53, twice. By day, with one of whole units before it:
  // 19200 of 21600 with 48, then 5407.6 of 4 x 900 + 20 x 100.04 = 5600.8 with 54.6.
  const day3 = day(3); const day4 = day(4);
  const before = await t.setHours('Line 6', day4, Array(24).fill({ target_rate: 15, hour_production_count: 800, target_production_count: 900, hour_reject_count: 2 }));
  const shiftsWere = await t.setShifts('Line 6', day3, [[5000, 6000, 15], [90.58, 100.55, 2.53], [90.58, 100.55, 2.53]]
    .map(([a, b, c]) => ({ shift_production_count: a, target_production_count: b, shift_reject_count: c })));
  const had = await t.setHours('Line 6', day3, [...Array(24).keys()].map((h) => (h < 4 ? { target_rate: 15, hour_production_count: 899, target_production_count: 900, hour_reject_count: 1 }
    : { target_rate: 100 / 60, hour_production_count: 90.58, target_production_count: 100.04, hour_reject_count: 2.53 })));
  const pick = async () => {
    const input = (n) => page.locator('.ia_dateTimeInputComponent:visible input').nth(n);
    await becomes("yesterday's dates in the fields", async () => [await input(0).inputValue(), await input(1).inputValue()], [au(day(1)), au(day(1))]);
    await t.pickDay(page, input(0), day3); await t.pickDay(page, input(1), day3);
  };
  try {
    await go('OEE', '/production-summary');
    await pick();
    const row = async () => (await table(page).innerText()).replace(/\s+/g, ' ').match(/Line 6 ([\d,.]+) ([\d,.]+) /);
    await becomes('the summary of line 6: made and rejected', async () => ((await row()) || []).slice(1, 3), ['5,408', '55']);
    await button(page, 'Line').click();
    await choose(page, drops(page).nth(2), 'Line 6');
    await choose(page, drops(page).nth(1), 'Hour');
    await becomes('an hour of it', async () => (await table(page).innerText()).includes('90.58') || (await table(page).innerText()).split(/\s+/).filter((x) => x === '91').length, (v) => v === true || v > 0);
    const column = async () => (await table(page).innerText()).replace(/\s+/g, ' ');
    await choose(page, drops(page).nth(1), 'Shift');
    const counts = async (starts) => [...(await column()).matchAll(new RegExp(`${starts} ([\\d,.]+) ([\\d,.]+) ([\\d,.]+) `, 'g'))].map((m) => m.slice(1, 4).join(' '));
    await becomes('made, target and rejects of its three shifts', () => counts('\\d\\d:00:00'), ['5,000 6,000 15', '91 101 3', '91 101 3']);
    await choose(page, drops(page).nth(1), 'Day');
    await t.pickDay(page, page.locator('.ia_dateTimeInputComponent:visible input').nth(0), day4);
    await becomes('made, target and rejects of both days', () => counts('Line 6 \\d\\d/\\d\\d/\\d{4}'), ['19,200 21,600 48', '5,408 5,601 55']);
    await go('OEE', '/line-view');
    await choose(page, drops(page).first(), 'Line 6');
    await button(page, 'Historical').click();
    await pick();
    const top = async () => (await page.locator('.psc-launchpad\\/oee\\/fit-data').innerText()).replace(/\s+/g, ' ');
    await becomes('Top Production: three hours of 90.58 against 100 after the four of 899 against 900', async () => { const shown = await top(); return [/\b99\.9% 899 900\b/g, /\b90\.6% 90\.58 100\b/g].map((re) => (shown.match(re) || []).length); }, [4, 3]);
    // What the lines are drawn at, read off the chart's own scale: the target ends at 100, above the 90.58 that was made.
    const ends = () => page.locator('.time-series-chart-component').nth(1).evaluate((e) => {
      const marks = [...e.querySelectorAll('svg text')].filter((x) => /^[\d,]+$/.test(x.textContent)).map((x) => { const b = x.getBoundingClientRect(); return [Number(x.textContent.replace(/,/g, '')), b.top + b.height / 2]; }).sort((a, b) => a[0] - b[0]);
      if (marks.length < 2) return [];
      const [lo, hi] = [marks[0], marks[marks.length - 1]]; const value = (y) => lo[0] + (y - lo[1]) * (hi[0] - lo[0]) / (hi[1] - lo[1]);
      return [...e.querySelectorAll('svg path')].filter((l) => l.getBoundingClientRect().width > e.clientWidth / 2 && l.getTotalLength()).map((l) => { const at = l.getScreenCTM(); const p = (n) => value(l.getPointAtLength(n).matrixTransform(at).y); return [Math.round(p(0)), Math.round(p(l.getTotalLength()))]; })
        .filter(([from]) => from > 800).map(([, to]) => to).filter((v, i, all) => all.indexOf(v) === i).sort((a, b) => b - a);  // the chart draws each line twice
    });
    await becomes('the target line and the line of what was made, at the end of the day', ends, (v) => v.length === 2 && Math.abs(v[0] - 100) <= 5 && Math.abs(v[1] - 90.58) <= 5);
  } finally {
    await t.setHours('Line 6', day3, had); await t.setHours('Line 6', day4, before); await t.setShifts('Line 6', day3, shiftsWere);
  }
}, { serial: true, size: { width: 1920, height: 1080 } });

test('Settings: what is typed as soon as the rate form opens is what is stored', async ({ page, go }) => {
  // The form's defaults once came after the form did, and landed on what had been typed meanwhile.
  await go('OEE', '/settings');
  await button(page, 'Line Rates...').click();
  await button(page, 'Manage Rates').click();
  const input = (n) => box(page).locator('input.ia_inputField:visible').nth(n);
  await page.locator('#popup-oee-manage-rates-popup .ia_table').getByText('default', { exact: true }).waitFor();
  for (const [name, first] of [['Quick 1', 0], ['Quick 2', 2], ['Quick 3', 0], ['Quick 4', 2]]) {
    await button(page, 'Add New Rate').click();
    const typed = { 0: name, 2: 'cartons' };
    for (const n of [first, 2 - first]) { await fill(page, input(n), typed[n]); }
    await button(box(page), 'Save New Rate').click();
    await becomes(`${name} stored`, async () => (await rates()).find((r) => r[0] === name), [name, 'cartons', 1, 'hour']);
    await becomes('the form closed', () => button(box(page), 'Save New Rate').isVisible(), false);
  }
  // The next one is clicked before the list has been drawn without the last: what goes is what the question names.
  for (let left = (await rates()).map((r) => r[0]); left.length > 1; left = (await rates()).map((r) => r[0])) {
    const row = page.locator('#popup-oee-manage-rates-popup .ia_table').getByText(left.find((n) => n !== 'default'), { exact: true });
    await becomes('the form on a rate', async () => { if (!(await button(box(page), 'Save Changes').isVisible())) await row.click(); return button(box(page), 'Save Changes').isVisible(); }, true);
    await button(box(page), 'Delete').click();
    const name = (await box(page).getByText(/^Delete .+\?$/).innerText()).match(/^Delete (.+)\?$/)[1];
    ok(name !== 'default', 'the form went to a rate that was not clicked');
    await button(box(page), 'Yes.  Delete.').click();
    await becomes(`${name} gone, and only that`, async () => (await rates()).map((r) => r[0]).sort(), left.filter((n) => n !== name).sort());
  }
}, { serial: true });

test('Settings: the outfeed and reject multipliers write their tags', async ({ page, go }) => {
  await go('OEE', '/settings');
  await choose(page, drops(page).nth(1), 'Line 5');
  await button(page, 'Line Rates...').click();
  for (const [n, leaf] of [[0, 'OutfeedFactor'], [1, 'RejectFactor']]) {
    const field = box(page).locator('input.ia_inputField:visible').nth(n);
    await type(page, field, 2);
    await becomes(leaf, () => tag(`OEE/Demo/Line 5/Config/${leaf}`), 2);
    await setTag(`OEE/Demo/Line 5/Config/${leaf}`, 1);
  }
});

test('Settings: the target slider decides which lines read as good', async ({ page, go }) => {
  await go('OEE', '/settings');
  await button(page, 'Project Settings...').click();
  await page.getByText('OEE Target').waitFor();
  const handle = page.locator('.ia_slider__handle');
  const read = async () => Number(await handle.getAttribute('aria-valuenow'));
  const readout = () => box(page).locator('[data-char]').evaluateAll((e) => e.sort((a, b) => b.dataset.index - a.dataset.index).map((x) => x.dataset.char).join('').trim());
  const slide = async (key, end) => { while (Math.abs(await read() - end) > 0.004) { const was = await read(); await handle.focus(); await page.keyboard.press(key); await becomes('the slider moved', read, (v) => v !== was); } await becomes('the target beside it, from the session', readout, `${Math.round(end * 100)}%`); };
  // The bars on show: a card also holds a hidden field that is painted bad while its line has a fault.
  const bars = (colour) => page.locator(`.psc-launchpad\\/oee\\/fit-lines [style*="--oee-${colour}"]`)
    .evaluateAll((e) => e.filter((x) => x.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && x.getBoundingClientRect().width > 0).length);
  // A line that has made nothing in the hour has a bar of no width, in either colour.
  const made = async () => (await t.ask({ read: [1, 2, 3, 4, 5, 6, 7].map((n) => `${t.TAGS}OEE/Demo/Line ${n}/HourOee/O`) })).filter((o) => o.value > 0).length;
  const show = async () => { await page.locator('.ia_popup [class*="close" i]').first().click(); await button(page, 'Overview').click(); await card(page, 'Line 7').waitFor(); };
  await becomes('the target shown', read, 0.45);
  await slide('ArrowRight', 1);
  await show();
  await becomes('good and bad against a target of 100%', async () => [await bars('good'), await bars('bad') === await made()], [0, true]);
  await button(page, 'Settings').click();
  await button(page, 'Project Settings...').click();
  await becomes('the target kept', read, 1);
  await slide('ArrowLeft', 0.29);
  await slide('ArrowLeft', 0);
  await show();
  await becomes('good and bad against a target of 0, as the tags have it', async () => [await bars('good') === await made(), await bars('bad')], [true, 0]);
});

test('Settings: the project settings show the database and the tag folder in use, to read only', async ({ page, go }) => {
  await go('OEE', '/settings');
  await button(page, 'Project Settings...').click();
  const fields = box(page).locator('input.ia_inputField');
  await becomes('the tag folder', () => fields.nth(1).inputValue(), `${t.TAGS}OEE/Demo`);
  if (!t.EDGE) await becomes('the database', () => fields.nth(0).inputValue(), 'OEE');
  ok(await fields.nth(0).isDisabled() && await fields.nth(1).isDisabled(), 'a field that Setup decides can be typed in');
});

test('Settings: each theme repaints the session', async ({ page, go }) => {
  await go('OEE', '/settings');
  const paint = () => page.evaluate(() => getComputedStyle(document.querySelector('.psc-launchpad\\/oee\\/card')).backgroundColor + [...document.querySelectorAll('link[href*="themes"]')].map((l) => l.href.split('/').pop()));
  const seen = new Set();
  for (const theme of ['Light', 'Light warm', 'Light cool', 'Dark', 'Dark warm', 'Dark cool']) {
    await choose(page, drops(page).first(), theme);
    await becomes(`the ${theme} stylesheet`, paint, (p) => new RegExp(theme.toLowerCase().replace(' ', '-') + '\\.css').test(p));
    seen.add((await paint()).split(')')[0]);
  }
  ok(seen.size >= 4, `only ${seen.size} different card colours over six themes`);
});

t.run();
