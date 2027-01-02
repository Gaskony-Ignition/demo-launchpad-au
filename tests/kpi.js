// KPI: the header, Overview, Trending, Alarming and Settings. The dashboard editor is in dashboard.js.
const { execFileSync } = require('child_process');
const fs = require('fs');
const t = require('./lib');
const { test, ok, becomes, tag, setTag, choose, button } = t;

const cls = (name) => `.psc-launchpad\\/kpi\\/fit-${name}`;
const num = (s) => Number(String(s).replace(/[^0-9.-]/g, ''));
const box = (page) => page.locator('.ia_popup').last();
const shut = async (page) => {
  await page.locator('.ia_popup > .close-icon').click();
  await becomes('the popup closed', () => page.locator('.ia_popup').count(), 0);
};
const drop = (scope, n) => scope.locator('.ia_dropdown:visible').nth(n);

const HEADER = ['Overview', 'Dashboard', 'Trending', 'Alarming', 'Settings'];
for (const [name, route, proof] of [['Overview', '/', 'Object KPIs'], ['Dashboard', '/dashboard', 'Coil Temperature'], ['Trending', '/trending', 'Browse Tags'],
  ['Alarming', '/alarming', 'Display Path'], ['Settings', '/settings', 'History maintenance']]) {
  test(`header: ${name} button`, async ({ page, go }) => {
    await go('KPI', name === 'Overview' ? '/settings' : '/');
    await button(page, name).click();
    await page.locator(`:text("${proof}"):visible`).first().waitFor();
    ok(new URL(page.url()).pathname.replace(/\/$/, '').endsWith(`/${t.project('KPI')}${route}`.replace(/\/$/, '')), `the address is ${page.url()}`);
    await becomes(`${name} stands out as the current page`, () => t.chosen(page, HEADER), [name]);
  });
}

test('header: the current page stands out after going to one by its address and back by a button', async ({ page, go }) => {
  // The gateway still holds the first Overview then, and does not start it a second time.
  await go('KPI', '/');
  await go('KPI', '/dashboard/dash2');
  await becomes('Dashboard stands out', () => t.chosen(page, HEADER), ['Dashboard']);
  await button(page, 'Overview').click();
  await page.getByText('Object KPIs').waitFor();
  await becomes('Overview stands out', () => t.chosen(page, HEADER), ['Overview']);
});

test('header: the five icons of a narrow window, by click and by key', async ({ page, go }) => {
  await go('KPI', '/');
  const icons = page.locator('svg[class*="kpi/header/icon-"]');
  await becomes('five icons', () => icons.count(), 5);
  for (const [i, route] of [[1, '/dashboard'], [2, '/trending'], [3, '/alarming'], [4, '/settings']]) {
    await icons.nth(i).click();
    await becomes('the page the icon opens', () => new URL(page.url()).pathname, (p) => p.endsWith(route));
  }
  await icons.nth(0).focus();
  await page.keyboard.press('Enter');
  await becomes('the page Enter opens', () => new URL(page.url()).pathname.replace(/\/$/, ''), (p) => p.endsWith('/' + t.project('KPI')));
}, { size: { width: 470, height: 800 } });

// The first dashboard is made of the same components as Overview: what they do is checked on both pages.
const BOTH = [['Overview', '/'], ['Dashboard', '/dashboard']];
for (const [where, route] of BOTH) test(`${where}: the pencil unlocks the note, and the note lands in its tag`, async ({ page, go }) => {
  const before = await tag('KPI/Notepad');
  await go('KPI', route);
  const note = page.locator(cls('notepad') + ' textarea');
  const pencil = page.locator(cls('notepad') + ' svg').first();
  ok(await note.isDisabled(), 'the note can be typed in before the pencil is pressed');
  await pencil.click();
  await becomes('the note unlocked', () => note.isEnabled(), true);
  const text = `Filter due ${Date.now()}`;
  await note.fill(text); await note.blur();
  await becomes('the tag', () => tag('KPI/Notepad'), text);
  await pencil.focus(); await page.keyboard.press('Enter');
  await becomes('the note locked by key', () => note.isDisabled(), true);
  await setTag('KPI/Notepad', before);
}, { serial: true });

// Every value on the page opens its own history: the popup names the tag and tables its samples.
const history = async (page, name) => {
  await box(page).getByText(`${name} Historical Data`).waitFor();
  await becomes('samples in the table', () => box(page).locator('.ia_table').last().innerText(), (s) => /\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d\s+[\d,.]+/.test(s));
  await becomes('the pen drawn', () => box(page).locator('[class*="powerChart"]').first().innerText(), (s) => s.includes(name) && !/Bad_|No Trend/.test(s));
};
const TILES = ['Ambient Temperature', 'Ambient Humidity', 'Work In Process (WIP)', 'Buffer', 'Average Cycle Time', 'Average Setup Time', 'Air Pressure', 'Energy Last 24hrs'];
test('Overview: each tile opens its own history, by click and by key', async ({ page, go }) => {
  await go('KPI', '/');
  for (const [i, name] of TILES.entries()) {
    const tile = page.locator(cls('tile')).filter({ hasText: name });
    if (i % 2) { await tile.focus(); await page.keyboard.press('Enter'); } else await tile.click();
    await history(page, name);
    await shut(page);
  }
});

test('Overview: every tile draws its day, from its first reading on', async ({ page, go }) => {
  // A day whose first minutes hold no sample: the step they fall in has no reading, and is not a zero to draw.
  if (!t.EDGE) {
    const [[id]] = await t.sql('KPI', "SELECT id FROM sqlth_te WHERE tagpath = 'kpi/airpressure' AND retired IS NULL");
    const edge = Date.now() - 24 * 3600e3;
    for (const [p] of await t.sql('KPI', 'SELECT pname FROM sqlth_partitions')) await t.ask({ update: `DELETE FROM ${p} WHERE tagid = ? AND t_stamp BETWEEN ? AND ?`, args: [id, edge - 1800e3, edge + 720e3], db: 'KPI' });
  }
  await go('KPI', '/');
  for (const name of TILES) {
    const heights = () => page.locator(cls('tile')).filter({ hasText: name }).locator('svg path').evaluateAll((all) => all.map((e) => [...(e.getAttribute('d') || '').matchAll(/([\d.]+)[ ,]+([\d.]+)/g)].map((m) => Number(m[2]))).find((v) => v.length > 20) || []);
    await becomes(`${name}: a line that does not start with a leap`, heights, (y) => y.length > 100 && Math.abs(y[0] - y[1]) < (Math.max(...y) - Math.min(...y)) / 2);
  }
}, { serial: true });

for (const [where, route] of BOTH) test(`${where}: the history popup of Daily Production fits the window and its close button works`, async ({ page, go }) => {
  await go('KPI', route);
  await page.locator(cls('daily')).click();
  await history(page, 'Daily Production');
  const b = await box(page).boundingBox();
  ok(b.y >= 0 && b.y + b.height <= 640, `the popup runs from ${b.y} to ${b.y + b.height} in a 640 px window`);
  await shut(page);
});

test('Overview: the line dropdown changes the six values, and each opens its history', async ({ page, go }) => {
  await go('KPI', '/');
  await choose(page, page.locator(cls('line') + ' .ia_dropdown'), 'Line 5');
  const values = page.locator(cls('value'));
  await becomes('the oil pressure of line 5', async () => Math.abs(num((await values.first().innerText()).split('\n')[0]) - await tag('KPI/Lines/Line5/OilPressure')) < 8, true);
  for (const [i, name] of [[0, 'Oil Pressure'], [3, 'Battery Capacity']]) {
    await values.nth(i).click();
    await history(page, name);
    await shut(page);
  }
});

for (const [where, route] of BOTH) test(`${where}: an active power bar opens the history of its line`, async ({ page, go }) => {
  await go('KPI', route);
  await page.locator(cls('bar')).filter({ hasText: 'Line 4' }).click();
  await box(page).getByText('Historical Data').first().waitFor();
  await becomes('samples of about 3,400 kW', () => box(page).locator('.ia_table').last().innerText(), (s) => /\s[23],\d{3}/.test(s));
  await shut(page);
});

for (const [where, route] of BOTH) test(`${where}: the trend changes its aggregation without opening, and opens on a click`, async ({ page, go }) => {
  await go('KPI', route);
  const trend = page.locator(cls('line-chart')).filter({ hasText: 'Hourly Case Analysis' });
  // How low the production line is drawn, on average: the least of each hour of a rising count lies below the most.
  // The chart grows into place, and holds its first frame for a moment on a busy machine. So a level counts once the page has
  // painted 40 frames without moving it.
  const still = () => trend.evaluate(async (chart) => {
    const y = (d) => [...d.matchAll(/[MLC,]?(-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[2]));
    const level = () => {
      const lines = [...chart.querySelectorAll('svg path')].map((e) => y(e.getAttribute('d') || '')).filter((v) => v.length > 12 && Math.max(...v) - Math.min(...v) > 5);
      return lines.length ? lines[0].reduce((a, b) => a + b, 0) / lines[0].length : null;
    };
    const before = level(); let moved = false;
    for (let n = 0; n < 40; n++) { await new Promise(requestAnimationFrame); moved = moved || level() !== before; }
    return moved ? null : before;
  });
  const most = await becomes('a line drawn', still, (v) => v !== null);
  const swatches = () => trend.locator('.legend-container rect, .legend-container path').evaluateAll((e) => [...new Set(e.map((x) => getComputedStyle(x).fill))]);
  await becomes('the two lines drawn in a colour each', swatches, (v) => v.length === 2);
  await choose(page, trend.locator('.ia_dropdown'), 'Minimum');
  await becomes('the least of each hour, drawn lower', still, (v) => v > most + 0.8);
  await choose(page, trend.locator('.ia_dropdown'), 'Maximum');
  await becomes('the most of each hour again', still, (v) => v !== null && Math.abs(v - most) < 0.5);
  ok(await page.locator('.ia_popup').count() === 0, 'choosing an aggregation opened the popup as well');
  await trend.locator('text=Hourly Case Analysis').click();
  await box(page).getByText('Daily Production Expected').first().waitFor();
  await shut(page);
});

for (const [where, route] of BOTH) test(`${where}: the bar chart follows its period, interval, aggregation and dates`, async ({ page, go }) => {
  await go('KPI', route);
  const chart = page.locator(cls('bar-chart'));
// The chart keeps its spare labels in the page, drawn outside its own frame.
  const axis = () => chart.locator('.chart-wrapper').evaluate((e) => {
    const f = e.getBoundingClientRect();
    return [...e.querySelectorAll('text')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && b.left >= f.left && b.right <= f.right; }).map((x) => x.textContent).join(' ');
  });
  await becomes('24-hour times on the axis', axis, (s) => /\b\d\d:00\b/.test(s) && !/\d\s?[AP]M/.test(s));
  await choose(page, drop(chart, 1), 'Day');
  await becomes('DD/MM dates on the axis', axis, (s) => /\b\d\d\/12\b|\b\d\d\/\d\d\b/.test(s) && !/\d\d:00/.test(s));
  await choose(page, drop(chart, 0), 'Last 7 days');
  await choose(page, drop(chart, 2), 'Average');
  await becomes('the axis still drawn', axis, (s) => /\d\d\/\d\d/.test(s));
  await chart.getByText('Historical', { exact: true }).click();
  await becomes('two dates to pick', () => chart.locator('.ia_dateTimeInputComponent:visible').count(), 2);
  const day = (back) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d; };
  const dates = chart.locator('.ia_dateTimeInputComponent:visible input');
  await becomes('dates in the fields', async () => [await dates.nth(0).inputValue(), await dates.nth(1).inputValue()], (v) => v.every((x) => /^\d\d\//.test(x)));
  await t.pickDay(page, dates.nth(0), day(1)); await t.pickDay(page, dates.nth(1), day(0));
  await becomes('the dates as DD/MM/YYYY', () => dates.nth(1).inputValue(), (v) => new RegExp(`^\\d\\d/\\d\\d/${day(0).getFullYear()} \\d\\d:\\d\\d$`).test(v));
  const name = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  await becomes('only the days picked on the axis', axis, (s) => s.includes(name(day(1))) && !s.includes(name(day(3))));
  await chart.locator('[tabindex]').filter({ hasText: /^Realtime$/ }).focus();
  await page.keyboard.press('Enter');
  await becomes('the period back', () => chart.locator('.ia_dateTimeInputComponent:visible').count(), 0);
  await chart.locator('.chart-wrapper').click({ position: { x: 30, y: 5 } });
  await box(page).getByText('Daily Production Expected').first().waitFor();
  await shut(page);
});

test('Dashboard: an indicator, a gauge, a value and a sparkline open the history of their tag, by click and by key', async ({ page, go }) => {
  await go('KPI', '/dashboard');
  const small = (name) => page.locator('.dashboard-widget').filter({ hasText: name }).locator('[tabindex]').first();
  for (const [n, name] of ['Coil Temperature', 'Battery Capacity', 'Oil Pressure', 'Buffer'].entries()) {
    const w = small(name);
    if (n % 2) { await w.focus(); await page.keyboard.press('Enter'); } else await w.click();
    await history(page, name);
    await shut(page);
  }
});

// Setup's own maintenance view has no page: it is opened in the Designer. Here it gets one for as long as the test.
test('TagSetup: Export PDS downloads the simulator programme, and Point OPC to PDS repairs an item path', async ({ page, go }) => {
  const at = `/usr/local/bin/ignition/data/projects/${t.project('KPI')}/com.inductiveautomation.perspective/page-config/config.json`;
  const docker = (args, input) => execFileSync('docker', ['exec', '-i', '-u', 'ignition', t.CONTAINER, ...args], { input, encoding: 'utf8' });
  const kept = docker(['cat', at]);
  const config = JSON.parse(kept);
  config.pages['/tag-setup'] = { viewPath: docker(['sh', '-c', `cd /usr/local/bin/ignition/data/projects/${t.project('KPI')}/com.inductiveautomation.perspective/views && find . -name TagSetup | cut -c3-`]).trim() };
  try {
    docker(['sh', '-c', `cat > ${at}`], JSON.stringify(config));
    await t.ask({ scan: 'projects' });
    await becomes('the page', async () => { await go('KPI', '/tag-setup'); return button(page, 'Export PDS').isVisible(); }, true, 60000);
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Export PDS').click()]);
    ok(file.suggestedFilename() === 'Launchpad-OPC.csv', file.suggestedFilename());
    const csv = fs.readFileSync(await file.path(), 'utf8');
    ok(/^Time Interval/.test(csv) && /KPI\/AirPressure/.test(csv) && csv.split('\n').length > 50, `the file: ${csv.slice(0, 200)}`);
    const item = 'KPI/AirPressure.OpcItemPath';
    const right = await tag(item);
    ok(/^ns=1;s=\[Launchpad\]KPI\/AirPressure$/.test(right), right);
    await setTag(item, 'ns=1;s=[Launchpad]nowhere');
    await becomes('a wrong item path', () => tag(item), (v) => /nowhere/.test(v));
    await button(page, 'Point OPC to PDS').click();
    await becomes('the item path back', () => tag(item), right, 60000);
    if (!t.EDGE) {
      const { json } = await t.route('OEE', 'check');
      ok(json.check.tagDefinitions.ok, `it changed OEE's definitions: ${JSON.stringify(json.check.tagDefinitions)}`);
    }
    await becomes('the tag reading', async () => (await t.ask({ read: [`${t.TAGS}KPI/AirPressure`] }))[0].good, true);
  } finally {
    docker(['sh', '-c', `cat > ${at}`], kept);
    await t.ask({ scan: 'projects' });
  }
}, { serial: true });

test('Trending: both pens have data, and a tag from the browser becomes a pen', async ({ page, go }) => {
  await go('KPI', '/trending');
  const pens = () => page.locator('[class*="penDataDisplay"]').first().innerText();
  await becomes('both pens', pens, (s) => /Daily Production\s+[\d,]+/.test(s) && /Daily Production Expected\s+1,900/.test(s) && !/Bad_/.test(s));
  await page.getByText(t.EDGE ? 'AmbientHumidity' : 'ambienthumidity', { exact: true }).click();
  await button(page, 'Add Selected Tags').click();
  await becomes('the new pen', pens, (s) => /ambient ?humidity\s+4\d/i.test(s));
});

test('Alarming: an alarm can be filtered, acknowledged and shelved', async ({ page, go }) => {
  await go('KPI', '/alarming');
  const table = page.locator('.psc-launchpad\\/kpi\\/alarm-table');
  // The coils raise an alarm every few minutes, so every time listed is of the last day or two: any other date is misread.
  const au = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
  const dates = async () => [...(await table.innerText()).matchAll(/(\d+\/\d+\/\d{4}),? \d\d:\d\d:\d\d/g)].map((m) => m[1]);
  await becomes('alarms with DD/MM/YYYY times', dates, (v) => v.length > 0 && v.every((d) => [au(0), au(1)].includes(d)));
  const rows = table.locator('.alarmTableBodyRow').filter({ hasText: 'Unacknowledged' }).filter({ hasText: 'CoilTemperature' });
  // Only an alarm nobody has acknowledged can be; the coils raise one every few minutes.
  await becomes('an alarm to act on', () => rows.count(), (n) => n > 0, 60000);
  const name = (await rows.first().innerText()).match(/KPI\/Lines\/\w+\/CoilTemperature/)[0];
  const open = async () => (await t.ask({ alarms: t.EDGE ? 'edge' : 'launchpad' })).filter((a) => a[0].includes(name) && /, Unacknowledged/.test(a[1])).map((a) => a[2]);
  const tab = (what) => table.locator('.tab').filter({ hasText: what }).innerText().then(num);
  await rows.first().locator('.ia_checkbox').click();
  await table.locator('.shelveAlarmsButton').click();
  await page.getByText('5 minutes', { exact: true }).click();
  await becomes('one shelved', () => tab('SHELVED'), 1);
  await table.locator('.tab').filter({ hasText: 'SHELVED' }).click();
  await table.getByText(name.split('/')[2], { exact: false }).first().waitFor();
  await table.locator('.ia_checkbox').last().click();
  await table.getByText('Unshelve').first().click();
  await becomes('none shelved', () => tab('SHELVED'), 0);
  await table.locator('.tab').filter({ hasText: 'ACTIVE' }).click();
  // The coil may have raised several, and may raise its next meanwhile: one of those open now has to go.
  const row = rows.filter({ hasText: name }).first();
  const before = await open();
  await row.locator('.ia_checkbox').click();
  await table.locator('.ackAlarmsButton').click();
  await becomes('one acknowledged on the gateway', async () => { const now = await open(); return before.filter((id) => !now.includes(id)).length; }, 1);
  await table.getByText('Remove All').click();
  await becomes('every alarm listed without the filters', () => table.innerText(), (s) => !/Priority: Low/.test(s));
}, { serial: true });

test('Settings: each theme repaints the session', async ({ page, go }) => {
  await go('KPI', '/settings');
  const sheets = () => page.evaluate(() => [...document.querySelectorAll('link[href*="themes"]')].map((l) => l.href.split('/').pop()).join());
  const card = () => page.evaluate(() => getComputedStyle(document.querySelector('.psc-launchpad\\/kpi\\/card')).backgroundColor);
  const seen = new Set();
  for (const theme of ['Light', 'Light warm', 'Light cool', 'Dark', 'Dark warm', 'Dark cool']) {
    await choose(page, drop(page, 0), theme);
    await becomes(`the ${theme} stylesheet`, sheets, (p) => p.includes(theme.toLowerCase().replace(' ', '-') + '.css'));
    seen.add(await card());
  }
  ok(seen.size >= 4, `only ${seen.size} different card colours over six themes`);
});

t.run();
