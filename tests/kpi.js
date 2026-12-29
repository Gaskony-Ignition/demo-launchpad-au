// KPI: the header, Overview, Trending, Alarming and Settings. The dashboard editor is in dashboard.js.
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

for (const [name, route, proof] of [['Overview', '/', 'Object KPIs'], ['Dashboard', '/dashboard', 'Coil Temperature'], ['Trending', '/trending', 'Browse Tags'],
  ['Alarming', '/alarming', 'Display Path'], ['Settings', '/settings', 'History maintenance']]) {
  test(`header: ${name} button`, async ({ page, go }) => {
    await go('KPI', name === 'Overview' ? '/settings' : '/');
    await button(page, name).click();
    await page.locator(`:text("${proof}"):visible`).first().waitFor();
    ok(new URL(page.url()).pathname.replace(/\/$/, '').endsWith(`/${t.project('KPI')}${route}`.replace(/\/$/, '')), `the address is ${page.url()}`);
    await becomes(`${name} is drawn as the current page`, () => button(page, name).getAttribute('class'), (c) => /header\/button-selected/.test(c));
  });
}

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

test('Overview: the pencil unlocks the note, and the note lands in its tag', async ({ page, go }) => {
  const before = await tag('KPI/Notepad');
  await go('KPI', '/');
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
});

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

test('Overview: a history popup fits the window and its close button works', async ({ page, go }) => {
  await go('KPI', '/');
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

test('Overview: an active power bar opens the history of its line', async ({ page, go }) => {
  await go('KPI', '/');
  await page.locator(cls('bar')).filter({ hasText: 'Line 4' }).click();
  await box(page).getByText('Historical Data').first().waitFor();
  await becomes('samples of about 3,400 kW', () => box(page).locator('.ia_table').last().innerText(), (s) => /\s[23],\d{3}/.test(s));
  await shut(page);
});

test('Overview: the trend changes its aggregation without opening, and opens on a click', async ({ page, go }) => {
  await go('KPI', '/');
  const trend = page.locator(cls('line-chart'));
  const path = () => trend.locator('svg path').evaluateAll((e) => e.map((x) => x.getAttribute('d')).join('|'));
  await becomes('a line drawn', path, (d) => /[CL]/.test(d));
  const before = await path();
  await choose(page, trend.locator('.ia_dropdown'), 'Minimum');
  await becomes('another line drawn', path, (d) => d !== before && /[CL]/.test(d));
  ok(await page.locator('.ia_popup').count() === 0, 'choosing an aggregation opened the popup as well');
  await trend.locator('text=Hourly Case Analysis').click();
  await box(page).getByText('Daily Production Expected').first().waitFor();
  await shut(page);
});

test('Overview: the bar chart follows its period, interval, aggregation and dates', async ({ page, go }) => {
  await go('KPI', '/');
  const chart = page.locator(cls('bar-chart'));
  const axis = () => chart.locator('.chart-wrapper').evaluate((e) => [...e.querySelectorAll('text, tspan')].map((x) => x.textContent).join(' '));
  await becomes('24-hour times on the axis', axis, (s) => /\b\d\d:00\b/.test(s) && !/\d\s?[AP]M/.test(s));
  await choose(page, drop(chart, 1), 'Day');
  await becomes('DD/MM dates on the axis', axis, (s) => /\b\d\d\/12\b|\b\d\d\/\d\d\b/.test(s) && !/\d\d:00/.test(s));
  await choose(page, drop(chart, 0), 'Last 7 days');
  await choose(page, drop(chart, 2), 'Average');
  await becomes('the axis still drawn', axis, (s) => /\d\d\/\d\d/.test(s));
  await chart.getByText('Historical', { exact: true }).click();
  await becomes('two dates to pick', () => chart.locator('.ia_dateTimeInputComponent:visible').count(), 2);
  await chart.locator('[tabindex]').filter({ hasText: /^Realtime$/ }).focus();
  await page.keyboard.press('Enter');
  await becomes('the period back', () => chart.locator('.ia_dateTimeInputComponent:visible').count(), 0);
  await chart.locator('.chart-wrapper').click({ position: { x: 30, y: 5 } });
  await box(page).getByText('Daily Production Expected').first().waitFor();
  await shut(page);
});

test('Trending: both pens have data, and a tag from the browser becomes a pen', async ({ page, go }) => {
  await go('KPI', '/trending');
  const pens = () => page.locator('[class*="penDataDisplay"]').first().innerText();
  await becomes('both pens', pens, (s) => /Daily Production\s+[\d,]+/.test(s) && /Daily Production Expected\s+1,900/.test(s) && !/Bad_/.test(s));
  await page.getByText('ambienthumidity', { exact: true }).click();
  await button(page, 'Add Selected Tags').click();
  await becomes('the new pen', pens, (s) => /ambient ?humidity\s+4\d/i.test(s));
});

test('Alarming: an alarm can be filtered, acknowledged and shelved', async ({ page, go }) => {
  await go('KPI', '/alarming');
  const table = page.locator('.psc-launchpad\\/kpi\\/alarm-table');
  await becomes('alarms with DD/MM/YYYY times', () => table.innerText(), (s) => new RegExp(`\\d\\d/\\d\\d/${new Date().getFullYear()} \\d\\d:\\d\\d:\\d\\d`).test(s));
  const rows = table.locator('.alarmTableBodyRow');
  // Only an alarm nobody has acknowledged can be; the coils raise one every few minutes.
  await becomes('an alarm to act on', () => rows.count(), (n) => n > 0, 60000);
  const name = (await rows.first().innerText()).match(/KPI\/Lines\/\w+\/CoilTemperature/)[0];
  const state = async () => (await t.ask({ alarms: t.EDGE ? 'edge' : 'launchpad' })).filter((a) => a[0].includes(name)).map((a) => a[1]);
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
  const row = table.locator('.alarmTableBodyRow').filter({ hasText: name });
  await row.locator('.ia_checkbox').click();
  await table.locator('.ackAlarmsButton').click();
  await becomes('acknowledged on the gateway', state, (s) => s.length > 0 && s.some((x) => /, Acknowledged/.test(x)));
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
