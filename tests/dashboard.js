// KPI: the dashboards and their editor. Each test makes the dashboard it changes and removes it.
const { execFileSync } = require('child_process');
const t = require('./lib');
const { test, ok, same, becomes, sql, choose, type, button } = t;

const head = (page, icon) => page.locator(`svg.psc-launchpad\\/kpi\\/dashboard\\/header\\/button:has(#${icon})`);
const box = (page, id) => page.locator(`[id="popup-${id}"]`);
const widget = (page, text) => page.locator('#launchpadEditDashboard .dashboard-widget').filter({ hasText: text });
const FIELDS = ['id', 'name', 'icon', 'url', 'grid', 'cell_size', 'grid_rows', 'grid_cols', 'row_gutter_size', 'col_gutter_size'];

async function table(name, fields) {
  if (t.EDGE) return t.stored(`launchpad-kpi/${name}.json`);
  return (await sql('KPI', `SELECT ${fields.join(', ')} FROM ${name} ORDER BY id`)).map((r) => Object.fromEntries(fields.map((f, i) => [f, r[i]])));
}
const boards = () => table('ex_lp_dashboards', FIELDS);
const board = async (url) => (await boards()).find((b) => b.url === url);
const widgets = async (id) => (await table('ex_lp_dashboard_widgets', ['id', 'dashboard_id', 'widget_id', 'name', 'position'])).filter((w) => w.dashboard_id === id);
const values = async (id) => (await table('ex_lp_dashboard_widget_parameters', ['id', 'dashboard_widget_id', 'parameter_id', 'parameter_value'])).filter((p) => p.dashboard_widget_id === id);

const dock = (page, label) => page.locator('.docked-view, [class*="dock"]').getByText(label, { exact: true }).locator('xpath=../..').locator('input').first();
async function fill(field, value) { await field.click(); await field.press('Control+A'); await field.pressSequentially(String(value)); await field.press('Tab'); }

async function start(page, go, name, url) {
  await go('KPI', '/dashboard');
  await head(page, 'add').click();
  await button(page, 'Done').waitFor();
  const inputs = page.locator('input[type="text"]:visible');
  await becomes('a name offered', () => inputs.nth(0).inputValue(), (v) => /^Dashboard \d+$/.test(v));
  await fill(inputs.nth(0), name); await fill(inputs.nth(1), url);
  return inputs;
}
async function done(page) {
  await button(page, 'Done').click();
  await button(page, 'Done').waitFor({ state: 'hidden' });
}
// Drag over empty cells, pick the widget type, press Add.
async function add(page, type, from, to) {
  const cell = (r, c) => page.locator(`#launchpadEditDashboard .dashboard-cell`).nth((r - 1) * 20 + c - 1);
  const a = await cell(...from).boundingBox(); const b = await cell(...to).boundingBox();
  await page.mouse.move(a.x + 8, a.y + 8); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up();
  await page.getByText('Add Widget', { exact: true }).waitFor();
  await page.getByText(type, { exact: true }).last().click();
  await button(page, 'Add').click();
  await page.getByText('Add Widget', { exact: true }).waitFor({ state: 'hidden' });
}
async function control(page, target, what) {
  if (!(await target.locator('.widget-control').count())) await target.click({ position: { x: 20, y: 60 } });
  const c = target.locator(`.widget-control-${what}`);
  await c.waitFor();
  const r = await c.boundingBox();
  await page.mouse.click(r.x + r.width / 2, r.y + r.height - 4);
}
// Drag a selected widget; the grid gives it a new area once the drop is taken.
async function drag(page, target, dx, dy) {
  // The pencil is a toggle: a widget just configured is moved only once it is pressed again.
  if (/isConfiguring/.test(await target.getAttribute('class'))) await control(page, target, 'edit');
  else await target.click({ position: { x: 20, y: 60 } });
  await page.locator('.moveHandle').first().waitFor();
  const area = () => target.getAttribute('data-row');
  const was = await area(); const r = await target.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy, { steps: 10 }); await page.mouse.up();
  await becomes('the widget moved', area, (v) => v !== was);
}
async function pick(page, ...names) {
  const tree = box(page, 'tag-tree');
  for (const name of names) {
    const row = tree.locator('.tree-row').filter({ hasText: name instanceof RegExp ? name : new RegExp(`^\\s*${name}\\s*$`) }).first();
    await row.locator('.tree-item-label').click();
    await becomes(`${name} selected`, () => row.getAttribute('class'), (c) => /node-selected/.test(c));
  }
  await button(tree, 'Select').click();
  await tree.waitFor({ state: 'hidden' });
}
async function save(page, url) {
  await button(page, 'Save').last().click();
  return becomes('the dashboard stored', () => board(url), (b) => !!b);
}
async function remove(url) {
  const b = await board(url);
  if (b && !t.EDGE) {
    for (const w of await widgets(b.id)) await t.ask({ update: 'DELETE FROM ex_lp_dashboard_widget_parameters WHERE dashboard_widget_id = ?', args: [w.id], db: 'KPI' });
    await t.ask({ update: 'DELETE FROM ex_lp_dashboard_widgets WHERE dashboard_id = ?', args: [b.id], db: 'KPI' });
    await t.ask({ update: 'DELETE FROM ex_lp_dashboards WHERE id = ?', args: [b.id], db: 'KPI' });
  }
}

test('the dropdown opens a dashboard at its own address, and the address opens it directly', async ({ page, go }) => {
  await go('KPI', '/dashboard');
  await choose(page, page.locator('.ia_dropdown:visible').first(), 'Dashboard 2');
  await page.getByText('Line 3 Battery vs Prod Rate').waitFor();
  ok(page.url().endsWith('/dashboard/dash2'), page.url());
  // The session is the same one after a reload, so Dashboard 2 is drawn until the page reports its address.
  await go('KPI', '/dashboard/dash1');
  await becomes('Dashboard 1 chosen', () => page.locator('.ia_dropdown:visible').first().innerText(), 'Dashboard 1');
  await page.getByText('Daily Production', { exact: true }).first().waitFor();
});

test('add: every detail, a widget with its parameters, save, and Refresh shows a change made elsewhere', async ({ page, go }) => {
  await remove('line-six');
  const inputs = await start(page, go, 'Line Six', 'line-six');
  await page.locator('svg:has(#search):visible').first().click();
  const icons = box(page, 'icon-picker');
  await fill(icons.locator('input').first(), 'local_shipping');
  await icons.locator('svg:has(#local_shipping)').first().click();
  await becomes('the icon previewed', () => icons.locator('input').last().inputValue(), 'local_shipping');
  await button(icons, 'Select').click();
  await becomes('the icon chosen', () => inputs.nth(2).inputValue(), 'local_shipping');
  await page.getByText('Fixed', { exact: true }).click();
  await page.getByText(/Cell Size/i).first().waitFor();
  await type(page, inputs.nth(3), 90);
  await page.getByText('Stretch', { exact: true }).click();
  await page.getByText(/Cell Size/i).first().waitFor({ state: 'hidden' });
  await type(page, inputs.nth(3), 24); await type(page, inputs.nth(4), 5); await type(page, inputs.nth(6), 7);
  await done(page);

  await add(page, 'Line Chart', [2, 2], [12, 9]);
  const chart = page.locator('#launchpadEditDashboard .dashboard-widget').first();
  await chart.waitFor();
  await control(page, chart, 'edit');
  const form = box(page, 'widget-parameters');
  await form.getByText('Parameters').waitFor();
  await fill(form.locator('input[type="text"]:visible').first(), 'Six');
  await fill(form.getByText('Title', { exact: true }).locator('xpath=../..').locator('input').first(), 'Air on six');
  await choose(page, form.locator('.ia_dropdown'), 'MinMax');
  await form.locator('svg:has(#search)').first().click();
  await pick(page, ...(t.EDGE ? [/Historian/, /Ignition-/, 'edge', 'KPI', 'AirPressure'] : ['launchpad', /:launchpad/, 'kpi', 'airpressure']));
  await becomes('the tag chosen', () => form.locator('input').evaluateAll((e) => e.map((x) => x.value).join()), (v) => /airpressure/i.test(v));
  await button(form, 'Save').click();
  await form.waitFor({ state: 'hidden' });
  const b = await save(page, 'line-six');
  same([b.name, b.icon, b.grid, b.grid_rows, b.row_gutter_size, b.grid_cols, b.col_gutter_size, b.cell_size], ['Line Six', 'local_shipping', 'stretch', 24, 5, 20, 7, 90], 'the stored details');
  const [w] = await becomes('the widget stored', () => widgets(b.id), (x) => x.length === 1);
  same([w.widget_id, w.name], [4, 'Six'], 'the stored widget');
  const v = (await becomes('its parameters stored', () => values(w.id), (x) => x.length === 4)).map((x) => x.parameter_value);
  ok(v.includes('MinMax') && v.includes('Air on six') && v.some((x) => /tag:kpi\/airpressure$/i.test(x)), `stored parameters: ${v}`);
  await becomes('its own page', () => page.url(), (u) => u.endsWith('/dashboard/line-six'));
  await page.getByText('Air on six').waitFor();

  if (t.EDGE) execFileSync('docker', ['exec', t.CONTAINER, 'sed', '-i', 's/"Line Six"/"Line 6"/', '/usr/local/bin/ignition/data/launchpad-kpi/ex_lp_dashboards.json']);
  else await t.ask({ update: 'UPDATE ex_lp_dashboards SET name = ? WHERE id = ?', args: ['Line 6', b.id], db: 'KPI' });
  await head(page, 'refresh').click();
  await becomes('the new name after Refresh', () => page.locator('.ia_dropdown:visible').first().innerText(), 'Line 6');
  await remove('line-six');
}, { serial: true });

test('edit: move, resize, reconfigure and delete a widget; Cancel keeps nothing', async ({ page, go }) => {
  await remove('shift-board');
  await start(page, go, 'Shift Board', 'shift-board'); await done(page);
  await add(page, 'Value', [2, 2], [8, 5]);
  await add(page, 'Simple Gauge', [2, 12], [10, 16]);
  const b = await save(page, 'shift-board');
  await becomes('two widgets stored', async () => (await widgets(b.id)).length, 2);
  await page.goto(t.clientUrl(t.URL, t.project('KPI'), '/dashboard/shift-board')); await t.settled(page);

  await head(page, 'edit').click();
  const all = page.locator('#launchpadEditDashboard .dashboard-widget');
  await becomes('both in the editor', () => all.count(), 2);
  await control(page, all.nth(0), 'edit');
  const form = box(page, 'widget-parameters');
  await form.locator('svg:has(#search)').first().click();
  await pick(page, t.EDGE ? 'edge' : 'launchpad', 'KPI', 'Buffer');
  await becomes('the tag chosen', () => form.locator('input[type="text"]:visible').nth(1).inputValue(), (v) => /KPI\/Buffer$/.test(v));
  await button(form, 'Save').click();
  await form.waitFor({ state: 'hidden' });
  const was = (await widgets(b.id)).map((w) => w.position);
  await drag(page, all.nth(0), 140, 120);
  await button(page, 'Cancel').last().click();
  await head(page, 'edit').waitFor();
  same((await widgets(b.id)).map((w) => w.position), was, 'Cancel stored a move');

  await head(page, 'edit').click();
  await becomes('both in the editor again', () => all.count(), 2);
  await control(page, all.nth(0), 'edit');
  await form.locator('svg:has(#search)').first().click();
  await pick(page, t.EDGE ? 'edge' : 'launchpad', 'KPI', 'Buffer');
  await becomes('the tag chosen again', () => form.locator('input[type="text"]:visible').nth(1).inputValue(), (v) => /KPI\/Buffer$/.test(v));
  await button(form, 'Save').click(); await form.waitFor({ state: 'hidden' });
  await drag(page, all.nth(0), 140, 120);
  const corner = await page.locator('.widget-resize-handle.south-east').boundingBox();
  const height = async () => (await all.nth(0).boundingBox()).height;
  const tall = await height();
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2); await page.mouse.down();
  await page.mouse.move(corner.x + 80, corner.y + 90, { steps: 10 }); await page.mouse.up();
  await becomes('the widget taller', height, (h) => h > tall + 20);
  await control(page, all.nth(1), 'delete');
  await button(page, 'Remove').click();
  await becomes('one left in the editor', () => all.count(), 1);
  await button(page, 'Save').last().click();
  const [left] = await becomes('one left stored', () => widgets(b.id), (x) => x.length === 1);
  const rows = (at) => at.split(',')[1] - at.split(',')[0];
  ok(!was.includes(left.position) && rows(left.position) > 6, `the move and the resize were not stored: ${was} became ${left.position}`);
  ok((await values(left.id)).some((x) => /KPI\/Buffer$/.test(x.parameter_value)), 'the tag was not stored');
  await remove('shift-board');
}, { serial: true });

test('details: Cancel puts the settings back, and a missing name, a missing or a taken address is refused', async ({ page, go }) => {
  await remove('spare');
  const count = (await boards()).length;
  const inputs = await start(page, go, 'Spare', 'spare');
  await done(page);
  await button(page, 'Edit Details').click();
  await button(page, 'Done').waitFor();
  await fill(inputs.nth(0), 'Changed');
  await page.getByText('Changed').first().waitFor();
  await button(page, 'Cancel').first().click();
  await becomes('the name back', async () => (await page.locator('body').innerText()).includes('Spare'), true);
  const refused = async (name, url, words) => {
    await button(page, 'Edit Details').click(); await button(page, 'Done').waitFor();
    for (const [i, v] of [[0, name], [1, url]]) { await inputs.nth(i).click(); await inputs.nth(i).press('Control+A'); await inputs.nth(i).press('Delete'); if (v) await inputs.nth(i).pressSequentially(v); await inputs.nth(i).press('Tab'); }
    await done(page);
    await button(page, 'Save').last().click();
    await page.getByText(words).waitFor();
    await button(box(page, 'message'), 'Close').click();
    await box(page, 'message').waitFor({ state: 'hidden' });
  };
  await refused('', 'spare', 'Please enter in a name');
  await refused('Spare', '', 'Please enter in a URL');
  await refused('Spare', 'dash1', "URL 'dash1' already exists. Please try another.");
  same((await boards()).length, count, 'dashboards stored');
}, { serial: true });

test('delete: No keeps the dashboard, Yes removes it with its widgets', async ({ page, go }) => {
  await remove('old-board');
  await start(page, go, 'Old Board', 'old-board'); await done(page);
  await add(page, 'Notepad', [2, 2], [8, 6]);
  const b = await save(page, 'old-board');
  const [w] = await becomes('its widget stored', () => widgets(b.id), (x) => x.length === 1);
  await becomes('its setting stored', async () => (await values(w.id)).length, 1);
  await page.goto(t.clientUrl(t.URL, t.project('KPI'), '/dashboard/old-board')); await t.settled(page);
  await head(page, 'edit').click();
  await button(page, 'Delete').click();
  await button(box(page, 'confirmation'), 'No').click();
  await box(page, 'confirmation').waitFor({ state: 'hidden' });
  ok(await board('old-board'), 'No deleted it');
  await button(page, 'Delete').click();
  await button(box(page, 'confirmation'), 'Yes').click();
  await becomes('it is gone', async () => !!(await board('old-board')), false);
  same([(await widgets(b.id)).length, (await values(w.id)).length], [0, 0], 'widgets and their settings left behind');
}, { serial: true });

test('the icon picker pages forward, back, to the end and to the start', async ({ page, go }) => {
  await start(page, go, 'Icons', 'icons');
  await page.locator('svg:has(#search):visible').first().click();
  const icons = box(page, 'icon-picker');
  // The icons are drawn from the top of the page, so the leading ones tell one page from another at any
  // moment. The pager's own arrows are icons too, and are there first.
  const shown = () => icons.locator('svg[tabindex] g.icon').evaluateAll((e) => e.map((x) => x.id).filter((id) => !/^(first_page|last_page|chevron_\w+|navigate_\w+)$/.test(id)).slice(0, 5).join());
  const first = await becomes('icons shown', shown, (s) => s.split(',').length === 5);
  const pager = (n) => icons.locator('[class*="view"] svg').filter({ has: page.locator('#first_page, #navigate_before, #navigate_next, #last_page, #chevron_left, #chevron_right') }).nth(n);
  await pager(2).click(); const second = await becomes('the next page', shown, (s) => s !== first);
  await pager(1).click(); await becomes('the page before', shown, first);
  await pager(3).click(); await becomes('the last page', shown, (s) => s !== first && s !== second);
  await pager(0).focus(); await page.keyboard.press('Enter'); await becomes('the first page by key', shown, first);
});

test('with no dashboard to show, Initiate Dashboard loads the list again', async ({ page, go }) => {
  const DIR = '/usr/local/bin/ignition/data/launchpad-kpi';
  const rename = (from, to) => (t.EDGE ? execFileSync('docker', ['exec', t.CONTAINER, 'sh', '-c', `mv ${DIR}/${from}*.json /tmp/ 2>/dev/null; mv /tmp/${to}*.json ${DIR}/ 2>/dev/null; true`])
    : t.ask({ update: `ALTER TABLE ${from} RENAME TO ${to}`, db: 'KPI' }));
  await rename('ex_lp_dashboards', 'ex_lp_away');
  try {
    await go('KPI', '/dashboard');
    await button(page, 'Initiate Dashboard').waitFor();
  } finally { await rename('ex_lp_away', 'ex_lp_dashboards'); }
  await button(page, 'Initiate Dashboard').click();
  await page.getByText('Coil Temperature').waitFor();
}, { serial: true });

t.run();
