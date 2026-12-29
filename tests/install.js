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

if (UPGRADE) {
  test('the older release is installed, set up and used', async ({ ctx }) => {
    await install(ctx, true);
    for (const p of PROJECTS) ok(/SETUP COMPLETE|"ok": ?true/.test(await setUp(ctx, p)), `${p} set up`);
    for (const p of PROJECTS) await setTag(`${p}/Notepad`, NOTE);
    if (!EDGE) {
      await ask({ update: "INSERT INTO ex_launchpad_oee_rate (rate_name, uom, target_rate, interval) VALUES ('Mine', 'cases', 12, 'minute')", db: 'OEE' });
      await ask({ update: "UPDATE ex_lp_dashboards SET name = 'Mine' WHERE id = 2", db: 'KPI' });
    }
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
  let restart = false;
  for (const p of PROJECTS) {
    const said = await setUp(ctx, p);
    restart = restart || /RESTART THE GATEWAY ONCE/.test(said);
    if (!EDGE) ok(/SETUP COMPLETE/.test(said) && !/\[(FAILED|!!)\]|FAILED/.test(said), said);
    const { json } = await t.route(p, 'check');
    ok(json.check.ok, `check: ${JSON.stringify(json.check)}`);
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
  // Tags set up by an older release are left running twice; Setup asks for the restart that ends it.
  same(restart, UPGRADE, 'Setup asks for a gateway restart');
  if (restart) {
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
  test('the upgrade kept the notes, rates and dashboards, and brought the stock project properties', async () => {
    for (const p of PROJECTS) {
      same(await tag(`${p}/Notepad`), NOTE, `${p} note`);
      same(inside('md5sum', `${DATA}/projects/${t.project(p)}/ignition/global-props/data.bin`).slice(0, 32), '09d72c9db67fa5bcc763dab27816d0c8', `${p} global-props`);
    }
    if (!EDGE) {
      same((await sql('OEE', "SELECT target_rate FROM ex_launchpad_oee_rate WHERE rate_name = 'Mine'")).length, 1, 'the rate');
      same((await sql('KPI', 'SELECT name FROM ex_lp_dashboards WHERE id = 2'))[0][0], 'Mine', 'the dashboard');
      await ask({ update: "DELETE FROM ex_launchpad_oee_rate WHERE rate_name = 'Mine'", db: 'OEE' });
      await ask({ update: "UPDATE ex_lp_dashboards SET name = 'Dashboard 2' WHERE id = 2", db: 'KPI' });
    }
    for (const p of PROJECTS) await setTag(`${p}/Notepad`, '');
  }, { serial: true, before: true });
}

t.run();
