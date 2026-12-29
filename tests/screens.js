// Every page, popup and transcript at 1366x640 and 1920x1080: nothing scrolls, nothing is cut off, nothing shows an
// error, and dates and units are Australian. A few data areas scroll inside themselves on purpose; they are named here.
const t = require('./lib');
const { test, ok, becomes, button } = t;

const OWN_SCROLL = [
  '.ia_table', '.ReactVirtualized__Grid',        // tables hold more rows than a screen
  '.ia_tagBrowser', '[class*="tagBrowser" i]',   // the tag browser's tree
  '[class*="powerChart" i]',                     // its pen table
  '[class*="alarmTable" i]',                     // its rows, and the button bar it keeps below until one is ticked
];
const measure = (page) => page.evaluate((own) => {
  const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const where = (e) => { const c = e.closest('[data-component]'); return `${c ? c.getAttribute('data-component') : e.tagName} "${(e.innerText || '').replace(/\s+/g, ' ').slice(0, 40)}"`; };
  const live = [...document.querySelectorAll('#app-container *')].filter((e) => e.closest('[data-component]') && seen(e));
  const out = [];
  for (const e of live) {
    const s = getComputedStyle(e);
    if (own.some((q) => e.closest(q))) continue;
    if ((e.scrollHeight > e.clientHeight && /auto|scroll/.test(s.overflowY)) || (e.scrollWidth > e.clientWidth && /auto|scroll/.test(s.overflowX))) {
      if (e.clientHeight) out.push(`scrolls: ${where(e)} ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
    }
    // Text drawn outside the box that clips it.
    if (e.children.length === 0 && e.tagName !== 'TEXTAREA' && e.textContent.trim() && !e.closest('svg')) {
      const range = document.createRange(); range.selectNodeContents(e); const b = range.getBoundingClientRect();
      for (let p = e; p && p.id !== 'app-container'; p = p.parentElement) {
        const ps = getComputedStyle(p);  // display: contents has no box, so clips nothing
        if (ps.display === 'contents' || !/hidden|clip|auto|scroll/.test(ps.overflowY)) continue;
        const c = p.getBoundingClientRect();
        // The letters, not their line box: capitals and digits in Noto Sans are 0.714 of the font size tall, on the box's middle.
        const lines = Math.max(1, Math.round(b.height / (parseFloat(getComputedStyle(e).lineHeight) || b.height)));
        const spare = (b.height / lines - 0.714 * parseFloat(getComputedStyle(e).fontSize)) / 2 + 1;
        if (b.bottom > c.bottom + spare || b.top < c.top - spare) out.push(`cut off: ${where(e)}`);
        break;
      }
      if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1) out.push(`off the window: ${where(e)}`);
    }
  }
  for (const e of document.querySelectorAll('[data-component="ia.input.dropdown"]')) if (seen(e) && e.clientWidth < 70) out.push(`squashed: ${where(e)} ${e.clientWidth} wide`);
  const text = [document.body.innerText, ...[...document.querySelectorAll('input')].filter(seen).map((e) => e.value)].join('\n');
  for (const e of document.querySelectorAll('.ia_qualityOverlay--error')) if (seen(e)) out.push(`error overlay: ${where(e)}`);
  if (/\bBad_\w+|No Trend Data/.test(text)) out.push('a pen with no data');
  if (/\bnull\b/.test(text)) out.push('the word null');
  if (/\b\d{1,2}:\d\d(:\d\d)?\s?[AP]M\b|\b\d{1,2}\s?[AP]M\b/.test(text)) out.push('a 12-hour time');
  if (/\bPSI\b|°F|\b(1[3-9]|2\d|3[01])\/\d{4}\b|\b\d\d\/(1[3-9]|2\d|3[01])\/\d{4}\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,? \d{1,2},? \d{4}\b/i.test(text)) out.push('a US unit or date');
  return [...new Set(out)];
}, OWN_SCROLL);

// Loaded = every component on the page has drawn; then the page must measure clean, not merely be on its way there.
const clean = (page, what) => becomes(what, () => measure(page), (m) => m.length === 0);
const PAGES = [
  ['OEE', '/', 'Line 7'], ['OEE', '/line-view', 'Top Production'], ['OEE', '/production-summary', 'Line 7'], ['OEE', '/settings', 'Shift Schedule...'],
  ['KPI', '/', '3,4'], ['KPI', '/dashboard', 'Battery Capacity'], ['KPI', '/dashboard/dash2', 'Line 3 Battery'], ['KPI', '/trending', 'Expected'],
  ['KPI', '/alarming', 'Display Path'], ['KPI', '/settings', 'Repair columns'],
];
const SIZES = [{ width: 1366, height: 640 }, { width: 1920, height: 1080 }];
for (const size of SIZES) {
  const at = `${size.width}x${size.height}`;
  for (const [proj, route, proof] of PAGES) {
    test(`${at} ${proj}${route}`, async ({ page, go }) => {
      await go(proj, route);
      await page.locator(`:text("${proof}"):visible`).first().waitFor();
      if (route === '/dashboard') await page.locator('.psc-launchpad\\/kpi\\/fit-bars .psc-launchpad\\/kpi\\/fit-bar').nth(6).waitFor();
      await clean(page, 'a clean page');
    }, { size });
  }
  const OEE = [['Shift Schedule...', 'Shifts'], ['Line Rates...', 'Reject'], ['Project Settings...', 'OEE Target']];
  for (const [open, proof] of OEE) {
    test(`${at} OEE popup ${open}`, async ({ page, go }) => {
      await go('OEE', '/settings');
      await button(page, open).click();
      await page.getByText(proof).first().waitFor();
      await clean(page, 'a clean popup');
      if (open === 'Line Rates...') {
        await button(page, 'Manage Rates').click(); await button(page, 'Add New Rate').waitFor();
        await clean(page, 'a clean rates popup');
      }
    }, { size });
  }
  test(`${at} OEE historical and line summary`, async ({ page, go }) => {
    await go('OEE', '/');
    await button(page, 'Historical').click();
    await page.getByText('Average Rate').first().waitFor();
    await clean(page, 'a clean Overview');
    await button(page, 'Production Summary').click();
    await button(page, 'Line').click();
    await clean(page, 'a clean summary of one line');
  }, { size });
  test(`${at} KPI history popups and historical bar chart`, async ({ page, go }) => {
    await go('KPI', '/');
    const chart = page.locator('.psc-launchpad\\/kpi\\/fit-bar-chart');
    await chart.getByText('Historical', { exact: true }).click();
    await clean(page, 'a clean historical bar chart');
    for (const which of ['daily', 'line-chart']) {
      await page.locator(`.psc-launchpad\\/kpi\\/fit-${which}`).click({ position: { x: 20, y: 20 } });
      await page.getByText('Data for Previous').waitFor();
      await clean(page, 'a clean popup');
      await page.locator('.ia_popup > .close-icon').click();
    }
  }, { size });
  test(`${at} KPI dashboard editor, its details and a widget's settings`, async ({ page, go }) => {
    await go('KPI', '/dashboard');
    await page.locator('svg.psc-launchpad\\/kpi\\/dashboard\\/header\\/button:has(#edit)').click();
    await page.locator('#launchpadEditDashboard .psc-launchpad\\/kpi\\/fit-bar').nth(6).waitFor();
    await clean(page, 'a clean editor');
    await button(page, 'Edit Details').click();
    await button(page, 'Done').waitFor();
    await clean(page, 'clean details');
  }, { size });
  for (const proj of ['OEE', 'KPI']) {
    test(`${at} ${proj} settings with the Check and Setup transcripts`, async ({ page, go }) => {
      await go(proj, '/settings');
      await button(page, 'Check').click();
      await page.getByText(/everything is in place/).waitFor();
      await clean(page, 'a clean Check result');
      await button(page, 'Set up this gateway').click();
      await page.getByText(/SETUP COMPLETE/).waitFor();
      await clean(page, 'a clean Setup transcript');
    }, { size, serial: true });
  }
}

test('the page itself never scrolls at the sizes between', async ({ page, go }) => {
  for (const [w, h] of [[1366, 700], [1440, 820], [1600, 900], [1680, 999], [1680, 1000]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [proj, route] of [['OEE', '/'], ['KPI', '/']]) {
      await go(proj, route);
      await clean(page, `${proj} at ${w}x${h}`);
    }
  }
  ok(true);
});

t.run();
