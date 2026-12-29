// Fail if a project page SCROLLS AS A PAGE at the smallest window we support.
//
//   node tools/check_page_scroll.js http://localhost:8988 KPI / /trending /alarming
//   node tools/check_page_scroll.js --gateway module-testing KPI / /trending
//
// A page scrollbar is a defect here, not a preference (house rule):
// on an operations screen the thing you need is as likely to be below the fold
// as above it, and nothing on the page says there is a below-the-fold. Cards
// and tables scroll INSIDE themselves; the page does not.
//
// The trap this exists for: Perspective does not scroll the document. It
// scrolls a wrapper element inside it, so `document.documentElement.scrollHeight`
// reads clean on a page that is visibly scrolling, and every headless check
// written against the document passes. The KPI Overview shipped in 3.3.0
// hiding 844px that way.
//
// It measures at 1366x640 by default -- the laptop-first floor
// (ui-design-guidelines.md §0: a 1366x768 laptop screen after the browser's
// own chrome), not the full 768 a maximised browser window gets before
// subtracting that chrome. Widen it with --size WxH; the page is expected to
// be correct at anything larger, so the floor is the only size worth gating.
//
// --gateway <name> resolves the URL from the toolkit's credentials file
// instead of a positional BASE, the same convention a11y-check.js uses, so
// package.sh's release gate never has to carry a gateway address in a
// public repo's tracked file.
//
// RUN IT AGAINST THE STANDARD GATEWAY. Not because Edge is exempt, but because
// Edge's Perspective session cap is one at a time and it does not release a
// slot when the browser closes, so a multi-page run there measures error pages
// however patiently it is paced. It does not need to: the Edge zip differs from
// the standard zip ONLY in the provider substitutions, so the layout under test
// is the same file. Prove that rather than assume it -
//
//   diff <(unzip -p dist/KPI_Edge.zip <view> | sed 's/\[edge\]/[Launchpad]/g') \
//        <(unzip -p dist/KPI.zip <view>)
//
// - and check Edge's own behaviour, the parts that really do differ, with
// LP_EDITION=edge on the suites in tests/.
const fs = require('fs');
const path = require('path');
const gw = require('./lib/gateway');
const { chromium } = gw;

function arg(n, d) { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; }
const SIZE = arg('size', '1366x640');
const GW_NAME = arg('gateway', '');

// Same credentials file and KEY=VALUE format a11y-check.js reads (the scan
// skill's convention) -- read directly rather than importing across skills.
function credentialsUrl(name) {
  const tk = process.env.IGNITION_TOOLKIT;
  if (!tk) throw new Error('IGNITION_TOOLKIT is not set: point it at the ignition-claude-toolkit checkout');
  const cfg = path.join(tk, 'plugins/ignition/config.local.json');
  let file = process.env.IGNITION_SCAN_CREDS || process.env.IGNITION_GATEWAYS_ENV;
  try { file = file || JSON.parse(fs.readFileSync(cfg, 'utf8')).scan_credentials_file; } catch (e) { /* none */ }
  const kv = {};
  for (const line of (file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0 && !line.trim().startsWith('#')) kv[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const url = kv[name + '.url'];
  if (!url) throw new Error('no credentials for gateway ' + name);
  return url;
}
// Closing the browser context does not free an Ignition Edge Perspective
// session immediately - the gateway holds it for a while, and the next page
// gets "Sessions Exceeded" instead of a page. Edge's cap is small enough that
// even a strictly sequential run trips it, so leave a gap between pages there:
//   --gap 45   (seconds; 0 is fine on a standard gateway)
const GAP = Number(arg('gap', '0')) * 1000;
const [W, H] = SIZE.split('x').map(Number);
// Strip every --flag and its value, whatever the flag, so the positional
// arguments stay positional. Filtering on one known flag name silently ate the
// wrong tokens the moment a second flag was added.
const rest = [];
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith('--')) { i++; continue; }
  rest.push(process.argv[i]);
}
const BASE = (GW_NAME ? credentialsUrl(GW_NAME) : (rest[0] || 'http://localhost:8988')).replace(/\/+$/, '');
const PROJECT = (GW_NAME ? rest[0] : rest[1]) || 'KPI';
const _routes = GW_NAME ? rest.slice(1) : rest.slice(2);
const PAGES = _routes.length ? _routes : ['/'];

(async () => {
  const browser = await chromium.launch();
  const bad = [];
  for (const path of PAGES) {
    // ONE page per context: Edge caps concurrent Perspective sessions and a
    // run that opens several at once fails on all of them.
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, userAgent: gw.UA });
    const page = await ctx.newPage();
    // A page that never drew does not scroll either, so not drawing is a failure of its own. On Edge a session
    // over the cap gets a full page that says "Sessions Exceeded".
    try { await gw.openPage(page, BASE, PROJECT, path); } catch (e) {
      const said = (await page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\s+/g, ' ').slice(0, 80);
      bad.push(`${PROJECT}${path}: did not render (${said || e.message.split('\n')[0]})`);
      console.log(`  FAIL ${PROJECT}${path}  did not render`);
      await ctx.close();
      continue;
    }

    const worst = await page.evaluate(() => {
      // The page-level scroller is whatever wraps the view: it is the outermost
      // element that can scroll and is as tall as the viewport.
      let worst = null;
      const vh = document.documentElement.clientHeight;
      document.querySelectorAll('*').forEach((el) => {
        const over = el.scrollHeight - el.clientHeight;
        if (over <= 2) return;
        if (el.clientHeight < vh - 120) return;   // an inner card, not the page
        const cs = getComputedStyle(el);
        if (cs.overflowY === 'visible') return;   // clipping is a different check
        if (!worst || over > worst.hidden) {
          worst = { hidden: over, id: el.getAttribute('data-component-path') || el.className || el.tagName };
        }
      });
      const doc = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (doc > 2 && (!worst || doc > worst.hidden)) worst = { hidden: doc, id: 'document' };
      return worst;
    });
    if (worst) {
      bad.push(`${PROJECT}${path}: ${worst.hidden}px below the fold (${worst.id})`);
      console.log(`  FAIL ${PROJECT}${path}  ${worst.hidden}px hidden`);
    } else {
      console.log(`  ok   ${PROJECT}${path}`);
    }
    await ctx.close();
    if (GAP && path !== PAGES[PAGES.length - 1]) {
      console.log(`       (waiting ${GAP / 1000}s for the session to be released)`);
      await new Promise((r) => setTimeout(r, GAP));
    }
  }
  await browser.close();
  if (bad.length) {
    console.error(`\npage-scroll check FAILED at ${SIZE}:`);
    bad.forEach((b) => console.error('    ' + b));
    console.error('\nA page must not scroll. Give the cards a floor they stay');
    console.error('legible at and let the one that still overflows scroll itself.');
    process.exit(1);
  }
  console.log(`\npage-scroll check passed at ${SIZE}: no page scrolls`);
})();
