// The install itself, on a gateway that has never seen the projects: import, look, press Set up this gateway.
// With LP_OLD_*_ZIP set, an older release is installed and used first, and the zips under test go over it.
// Run by tests/run.sh, which starts the gateway and names the zips.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const t = require('./lib');
const { test, ok, same, becomes, tag, setTag, sql, ask, button, EDGE, until } = t;

const DATA = '/usr/local/bin/ignition/data';
const ONE = process.env.LP_ONE;
const pulse = () => (ONE === 'KPI' ? tag('KPI/AirPressure') : t.counted());
const PROJECTS = ONE ? [ONE] : ['OEE', 'KPI'];
const zip = (proj, old) => process.env[`LP_${old ? 'OLD_' : ''}${proj}_ZIP`];
const UPGRADE = !!zip(PROJECTS[0], true);
const inside = (...args) => execFileSync('docker', ['exec', '-u', 'root', t.CONTAINER, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const log = () => execFileSync('sh', ['-c', `docker logs ${since && `--since ${since}`} ${t.CONTAINER} 2>&1`], { encoding: 'utf8', maxBuffer: 1 << 28 });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-install-'));

function probeZip() {
  const out = path.join(work, 'LpProbe.zip');
  if (!fs.existsSync(out)) execFileSync('zip', ['-qr', out, '.'], { cwd: path.join(__dirname, 'probe') });
  return out;
}

async function signedIn(ctx) {
  const page = await ctx.newPage();
  await t.login(page, t.URL, 'admin', 'password');
  return page;
}
async function install(ctx, old) {
  const page = await signedIn(ctx);
  if (!EDGE) {
    if (old || !UPGRADE) await t.importProject(page, { name: 'LpProbe', file: probeZip() });
    for (const p of PROJECTS) await t.importProject(page, { name: p, file: zip(p, old), overwrite: UPGRADE && !old });
  } else {
    // docs/EDGE.md: empty Edge's own project folder, put the zip's files in it, scan.
    const dir = fs.mkdtempSync(path.join(work, 'edge-'));
    execFileSync('unzip', ['-q', zip(ONE, old), '-d', dir]);
    execFileSync('unzip', ['-qo', probeZip(), 'com.inductiveautomation.webdev/*', '-d', dir]);
    inside('sh', '-c', `rm -rf ${DATA}/projects/Edge/*`);
    execFileSync('sh', ['-c', `tar -C "$1" -cf - . | docker exec -i -u root ${t.CONTAINER} tar -C ${DATA}/projects/Edge -xf -`, 'sh', dir]);
    inside('chown', '-R', 'ignition:ignition', `${DATA}/projects/Edge`);
    // The first scan registers the project, the next its WebDev routes.
    await until('the project to answer', async () => { await t.scanProjects(page, t.URL); return (await t.http('/system/webdev/Edge/probe', { method: 'POST', body: '{"read":[]}', headers: { 'Content-Type': 'application/json' } })).status === 200; }, 90000, 3000);
  }
  await page.close();
}
// Press Set up this gateway and return its transcript. Edge has no page to press it on before the first setup.
async function setUp(ctx, proj) {
  if (EDGE) {
    const r = await t.route(proj, 'setup');
    ok(r.json && r.json.ok, `setup: ${r.text.slice(0, 800)}`);
    return r.text;
  }
  const page = await ctx.newPage();
  await t.openPage(page, t.URL, proj, '/settings');
  await button(page, 'Set up this gateway').click();
  const said = await until(`${proj}: a setup verdict`, () => t.transcript(page, 'SETUP (COMPLETE|FINISHED|FAILED)'), 420000, 500);
  await page.close();
  return said;
}
const broken = (page) => page.evaluate(() => ({
  nulls: (document.body.innerText.match(/\bnull\b/g) || []).length,
  undrawn: /not properly defined/.test(document.body.innerText) || (/Active Power/.test(document.body.innerText) && !/Line 7/.test(document.body.innerText)),
  // The hourly chart's scale reaches the 1,900 expected only once the seeded day is drawn.
  flat: [...document.querySelectorAll('.psc-launchpad\\/kpi\\/fit-line-chart')].some((e) => /Hourly/.test(e.innerText) && Math.max(0, ...[...e.querySelectorAll('svg text')].map((x) => Number(x.textContent.replace(/,/g, '')) || 0)) < 1500),
  overlays: [...document.querySelectorAll('.ia_qualityOverlay--error')].filter((e) => e.getBoundingClientRect().width > 0 && e.checkVisibility()).length,
}));
let since = '';  // when the gateway was restarted, if it was
const NOTE = 'kept over the upgrade';
// What a user has made by hand: Edge keeps it in files, the other editions in the projects' databases.
const store = (file) => `${DATA}/${file}`;
// Taken once: the release under test may be read on the other side of a midnight.
const yesterday = (() => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 1); return { from, to: +from + 86400e3 - 1, day: t.isoDay(1) }; })();
// Releases before 3.5.0 seeded no KPI history for the month before the one they were set up in.
const OLD_MONTH = yesterday.from.getMonth() !== new Date().getMonth();
const mine = {
  rates: async () => (EDGE ? t.stored('launchpad-oee/rate.json').filter((r) => r.rate_name === 'Mine').map((r) => [r.uom, r.target_rate, r.interval])
    : sql('OEE', "SELECT uom, CAST(target_rate AS REAL), interval FROM ex_launchpad_oee_rate WHERE rate_name = 'Mine'")),
  board: async () => (EDGE ? t.stored('launchpad-kpi/ex_lp_dashboards.json').filter((b) => b.id === 2).map((b) => [b.name, b.row_gutter_size]) : sql('KPI', 'SELECT name, row_gutter_size FROM ex_lp_dashboards WHERE id = 2')),
  edit: (file, change) => { const rows = t.stored(file); change(rows); execFileSync('docker', ['exec', '-i', '-u', 'ignition', t.CONTAINER, 'sh', '-c', `cat > ${store(file)}`], { input: JSON.stringify(rows) }); },
  // The hours and shifts of yesterday, a day that is over; and how many of its samples KPI holds.
  history: async () => {
    const out = {}; const { from, to, day } = yesterday;
    if (PROJECTS.includes('OEE')) for (const [table, key] of [['hour', 'hour_timestamp'], ['shift', 'shift_start']]) {
      const made = EDGE ? t.stored(`launchpad-oee/${table}/${day}.json`).filter((r) => r[key] >= +from && r[key] <= to).map((r) => r[`${table}_production_count`])
        : (await sql('OEE', `SELECT ${table}_production_count FROM ex_launchpad_oee_${table} WHERE ${key} BETWEEN ? AND ?`, [+from, to])).map((r) => r[0]);
      out[table] = [made.length, Math.round(made.reduce((a, b) => a + b, 0))];
    }
    if (PROJECTS.includes('KPI')) out.samples = await ask({ historyRows: `${t.TAGS}KPI/AirPressure`, from: +from, to });
    return out;
  },
};
let before; let counted;

if (UPGRADE) {
  test('the older release is installed, set up and used', async ({ ctx }) => {
    await install(ctx, true);
    for (const p of PROJECTS) ok(/SETUP COMPLETE|"ok": ?true/.test(await setUp(ctx, p)), `${p} set up`);
    for (const p of PROJECTS) await setTag(`${p}/Notepad`, NOTE);
    if (PROJECTS.includes('OEE')) {
      await t.ownSettings.make();
      await t.addRates([['Also', 'cases', 100, 'hour'], ['Mine', 'cases', 7.5, 'minute']]);
    }
    if (PROJECTS.includes('KPI')) {
      if (EDGE) mine.edit('launchpad-kpi/ex_lp_dashboards.json', (rows) => Object.assign(rows.find((b) => b.id === 2), { name: 'Mine', row_gutter_size: 9 }));
      else await ask({ update: "UPDATE ex_lp_dashboards SET name = 'Mine', row_gutter_size = 9 WHERE id = 2", db: 'KPI' });
    }
    if (PROJECTS.includes('OEE')) {
      await setTag('OEE/Demo/Line 2/Plc/State', 1);
      counted = await becomes('units made by line 2 under the older release', () => tag('OEE/Demo/Line 2/ShiftOee/ProductionCount'), (v) => v > 5, 90000);
    }
    before = await mine.history();
    ok([...(before.hour || []), ...(before.shift || [])].every((n) => n > 0) && (OLD_MONTH || !(before.samples < 50)), `history to keep: ${JSON.stringify(before)}`);
  }, { serial: true, before: true });
}

test('the zips install, and every file they hold is on the gateway', async ({ ctx }) => {
  await install(ctx, false);
  for (const p of PROJECTS) {
    const dir = path.join(work, `${p}-want`); fs.mkdirSync(dir);
    execFileSync('unzip', ['-q', zip(p), '-d', dir]);
    const at = `${DATA}/projects/${t.project(p)}`;
    const got = new Map(inside('sh', '-c', `cd ${at} && find . -type f -exec md5sum {} +`).trim().split('\n').map((l) => [l.slice(34), l.slice(0, 32)]));
    const want = execFileSync('find', ['.', '-type', 'f'], { cwd: dir, encoding: 'utf8' }).trim().split('\n');
    const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(path.join(dir, f))).digest('hex');
    // The gateway writes a manifest again in its own layout, and project.json without its last newline.
    same(want.filter((f) => !/(^|\/)(resource|project)\.json$/.test(f) && got.get(f) !== md5(f)), [], `${p}: files missing or different`);
    same(want.filter((f) => !got.has(f)), [], `${p}: files missing`);
    same([...got.keys()].filter((f) => !want.includes(f) && !f.includes('/probe/')), [], `${p}: files the zip does not have`);
  }
}, { serial: true, before: true });

if (!EDGE && !UPGRADE) {
  test('Setup stops at a connection of the same name that is not SQLite, and creates nothing', async ({ ctx }) => {
    for (const p of PROJECTS) {
      const dir = `${DATA}/config/resources/core/ignition/database-connection/${p}`;
      const config = '{"translator": "POSTGRES", "driver": "PostgreSQL", "connectURL": "jdbc:postgresql://127.0.0.1:1/none"}';
      inside('sh', '-c', `mkdir -p ${dir} && printf '%s' '${config}' > ${dir}/config.json`);
      const said = await setUp(ctx, p);
      ok(/POSTGRES, not SQLite/.test(said) && !/SETUP COMPLETE/.test(said), `${p}: ${said}`);
      same(inside('cat', `${dir}/config.json`), config, `${p}: the connection`);
      same(inside('sh', '-c', `ls ${DATA}/config/resources/core/ignition/tag-provider; ls ${DATA}/*.db 2>/dev/null || true`).split('\n').filter((l) => /launchpad|OEE|KPI/.test(l)), [], `${p}: things created`);
      inside('rm', '-rf', dir);
    }
  }, { serial: true, before: true });
}

test('Setup completes, and a page opened before it comes right on its own', async ({ ctx }) => {
  const early = [];
  if (!EDGE && !UPGRADE) {
    for (const [p, r] of [['OEE', '/'], ['OEE', '/line-view'], ['KPI', '/'], ['KPI', '/dashboard']]) {
      const page = await ctx.newPage();
      await page.goto(t.clientUrl(t.URL, p, r), { waitUntil: 'domcontentloaded' });
      await page.getByText('Settings', { exact: true }).first().waitFor();
      ok(!/Line 1\b/.test(await page.evaluate(() => document.body.innerText)) || (await broken(page)).nulls + (await broken(page)).overlays > 0, `${p}${r} shows nothing yet`);
      early.push([p + r, page]);
    }
  }
  for (const p of PROJECTS) {
    const said = await setUp(ctx, p);
    if (!EDGE) ok(/SETUP COMPLETE/.test(said) && !/\[(FAILED|!!)\]|FAILED/.test(said), said);
    const { json } = await t.route(p, 'check');
    // Tags set up by an older release are left running twice; both projects ask for the restart that ends it, until it is done.
    same(/RESTART THE GATEWAY ONCE/.test(said), UPGRADE, `${p}: Setup asks for a gateway restart`);
    same(Object.keys(json.check).filter((k) => json.check[k].ok === false), UPGRADE ? ['restart'] : [], `${p}: what Check finds not ready: ${JSON.stringify(json.check)}`);
  }
  if (!EDGE && !UPGRADE) {
    const page = await ctx.newPage();
    await t.openPage(page, t.URL, 'KPI', '/');
    await becomes('the seeded day on a page opened straight after Setup', async () => (await broken(page)).flat, false);
  }
  for (const [what, page] of early) {
    await page.bringToFront();
    // A page looks for what Setup makes once a minute.
    await becomes(`${what} with values, in the session opened before Setup`, async () => ({ ...await broken(page), line: /Line 1\b|Dashboard 1/.test(await page.evaluate(() => document.body.innerText)) }),
      (s) => !s.nulls && !s.overlays && !s.undrawn && !s.flat && s.line, 90000);
  }
  if (UPGRADE) {
    execFileSync('docker', ['restart', t.CONTAINER], { stdio: 'ignore' });
    since = new Date().toISOString();
    await until('the gateway running', async () => { const r = await fetch(`${t.URL}/StatusPing`).catch(() => null); return r && /"RUNNING"/.test(await r.text()); }, 180000);
    for (const p of PROJECTS) await becomes(`${p} in place after the restart`, async () => { const r = await t.route(p, 'check'); return r.json ? r.json.check.ok : r.status; }, true, 120000);
  }
}, { serial: true, before: true });

test('Setup left no error in the log and no resource unsigned', async () => {
  // Another scan is when an unsigned resource would be applied again.
  await ask({ scan: 'config' });
  const n = await pulse();
  await becomes('the demo running on', pulse, (v) => v !== n, 60000);
  const lines = log().split('\n').filter((l) => /Error processing tag value|Unexpected error during|setup step .* failed|Tag clash|Shutting down tag provider 'launchpad'|Shutting down tag provider 'edge'/.test(l) && !/setup step database failed/.test(l));
  same(lines.slice(0, 3), [], `${lines.length} log lines`);
  same(inside('sh', '-c', `cd ${DATA}/config/resources/core; grep -rl launchpad-setup --include=resource.json --include=unary-resource.json . | xargs -r -d '\\n' grep -L lastModificationSignature || true`).trim(), '', 'unsigned resources');
}, { serial: true, before: true });

if (UPGRADE) {
  test('the upgrade kept the notes, shifts, rates, dashboards and history, and brought the stock project properties', async ({ page }) => {
    for (const p of PROJECTS) {
      same(await tag(`${p}/Notepad`), NOTE, `${p} note`);
      same(inside('md5sum', `${DATA}/projects/${t.project(p)}/ignition/global-props/data.bin`).slice(0, 32), '09d72c9db67fa5bcc763dab27816d0c8', `${p} global-props`);
    }
    const now = await mine.history();
    if (OLD_MONTH && before.samples < 50) { ok(now.samples >= 90, `yesterday's samples, which only this release can seed: ${now.samples}`); now.samples = before.samples; }
    same(now, before, "yesterday's hours, shifts and samples, and their production");
    if (PROJECTS.includes('OEE')) {
      try {
        // The shift the upgrade fell in, and the restart it asks for: one row, with what the older release had counted.
        const open = async () => (EDGE ? t.storedDays('shift').filter((r) => r.line_name === 'Line 2' && r.shift_end == null).map((r) => r.shift_production_count)
          : (await sql('OEE', "SELECT shift_production_count FROM ex_launchpad_oee_shift WHERE line_name = 'Line 2' AND shift_end IS NULL")).map(([n]) => n));
        await becomes(`the shift in progress, ${counted} made before the upgrade`, open, (v) => v.length === 1 && v[0] >= counted, 70000);
        await t.ownSettings.check('after the upgrade, Setup and the restart');
        same(await mine.rates(), [['cases', 7.5, 'minute']], 'the rate');
        // On the page as well: the older release's table calls the column whole, and the rate before this one is.
        await t.openPage(page, t.URL, t.project('OEE'), '/settings');
        await button(page, 'Line Rates...').click();
        await button(page, 'Manage Rates').click();
        await becomes('both rates as they were typed', async () => (await page.locator('#popup-oee-manage-rates-popup .ia_table').innerText()).replace(/\s+/g, ' ').match(/Also 100 .*Mine 7\.5 /) !== null, true);
      } finally {
        await t.ownSettings.undo();
        await t.dropRates(['Also', 'Mine']);
      }
    }
    if (PROJECTS.includes('KPI')) {
      same(await mine.board(), [['Mine', 9]], 'the dashboard');
      if (EDGE) mine.edit('launchpad-kpi/ex_lp_dashboards.json', (rows) => Object.assign(rows.find((b) => b.id === 2), { name: 'Dashboard 2', row_gutter_size: 6 }));
      else await ask({ update: "UPDATE ex_lp_dashboards SET name = 'Dashboard 2', row_gutter_size = 6 WHERE id = 2", db: 'KPI' });
    }
    for (const p of PROJECTS) await setTag(`${p}/Notepad`, '');
  }, { serial: true, before: true });
}

t.run();
