// Install project zips the way a user does: the gateway's own Platform > Projects > Import Project dialog,
// then "Set up this gateway" on each project's Settings page.
//
//   node tools/install_ui.js --url http://localhost:8091 --zip OEE=dist/OEE.zip --zip KPI=dist/KPI.zip
//        [--overwrite] [--no-setup] [--user admin] [--password password]
//
// Copying files into data/projects tolerates what the importer rejects: a file its resource.json does not
// declare loads when copied and is dropped, with its whole resource, when imported. So this drives the dialog.
// Exit 1 if an import is refused or a Setup run does not reach SETUP COMPLETE.
const path = require('path');
const fs = require('fs');
const gw = require('./lib/gateway');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const URL = arg('url', 'http://localhost:8091').replace(/\/+$/, '');
const zips = process.argv.flatMap((a, i) => (a === '--zip' ? [process.argv[i + 1]] : [])).map((s) => {
  const at = s.indexOf('=');
  const file = path.resolve(s.slice(at + 1));
  if (at < 1 || !fs.existsSync(file)) { console.error(`--zip wants NAME=existing.zip, got "${s}"`); process.exit(2); }
  return { name: s.slice(0, at), file, overwrite: process.argv.includes('--overwrite') };
});
if (!zips.length) { console.error('nothing to install: pass --zip NAME=path'); process.exit(2); }

// Setup waits for the tag provider and the historian, then backfills: minutes on a bare gateway.
async function setUp(ctx, project) {
  const page = await ctx.newPage();
  await gw.openPage(page, URL, project, '/settings');
  await page.getByText('Set up this gateway', { exact: true }).first().click();
  const said = await gw.until(`${project}: a setup verdict`,
    () => gw.transcript(page, 'SETUP (COMPLETE|FINISHED|FAILED)'), 420000, 1000);
  console.log(said.split('\n').map((l) => '        ' + l).join('\n'));
  if (!/SETUP COMPLETE/.test(said)) throw new Error(`${project}: setup did not complete`);
  console.log(`  ok    ${project}: setup complete`);
  await page.close();
}

(async () => {
  const browser = await gw.chromium.launch();
  let code = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, userAgent: gw.UA });
    const page = await ctx.newPage();
    await gw.login(page, URL, arg('user', 'admin'), arg('password', 'password'));
    for (const z of zips) console.log(`  ok    imported ${z.name} from ${await gw.importProject(page, z)}`);
    if (!process.argv.includes('--no-setup')) for (const z of zips) await setUp(ctx, z.name);
  } catch (e) {
    console.log('  FAIL  ' + e.message.split('\n')[0]);
    code = 1;
  }
  await browser.close();
  process.exit(code);
})();
