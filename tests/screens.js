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
  }
  for (const e of live) {
    // Text cut by the box that clips it, on any side, in tables (left and right) and charts as well.
    // Its own text, not its children's: a table heading holds its sort arrows beside it.
    const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!texts.length || e.tagName === 'TEXTAREA') continue;
    const range = document.createRange(); range.setStartBefore(texts[0]); range.setEndAfter(texts[texts.length - 1]); const b = range.getBoundingClientRect();
    if (!b.width) continue;
    const inOwn = own.some((q) => e.closest(q));
    const st = getComputedStyle(e); const drawn = !!e.closest('svg'); const say = (what) => out.push(`${what}: ${where(e)} "${e.textContent.trim().slice(0, 30)}"`);
    // The letters, not their line box: capitals and digits in Noto Sans are 0.714 of the font size tall, on the box's middle.
    const lines = Math.max(1, Math.round(b.height / (parseFloat(st.lineHeight) || b.height)));
    const spare = (b.height / lines - 0.714 * parseFloat(st.fontSize)) / 2 + 1;
    if (st.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) say('cut short');
    // A label or a button holds its own text, whether or not its box would clip it.
    const own_ = e.closest('[data-component="ia.display.label"], [data-component="ia.input.button"]');
    if (own_ && !drawn) { const c = own_.getBoundingClientRect(); if (b.right > c.right + 1.5 || b.left < c.left - 1.5) say('wider than its box'); }
    for (let p = drawn ? e.parentElement : e; p && p.id !== 'app-container'; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (own.some((q) => p.matches(q)) && /auto|scroll/.test(ps.overflowY + ps.overflowX)) break;  // the rest is a scroll away
      if (ps.display === 'contents' || p.tagName === 'g') continue;  // no box, so clips nothing
      const clips = /hidden|clip|auto|scroll/; const c = p.getBoundingClientRect();
      const tall = !inOwn && clips.test(ps.overflowY) && (b.bottom > c.bottom + spare || b.top < c.top - spare);
      const wide = clips.test(ps.overflowX) && (b.right > c.right + 1 || b.left < c.left - 1);
      if (!tall && !wide) continue;
      // Charts park their spare labels, and Ignition's own tables and Power Chart their closed panels, wholly outside.
      if (!(drawn || inOwn) || (b.right > c.left && b.left < c.right && b.bottom > c.top && b.top < c.bottom)) say('cut off');
      break;
    }
    if (!inOwn && !drawn && (b.bottom > innerHeight + 1 || b.right > innerWidth + 1)) say('off the window');
  }
  for (const chart of document.querySelectorAll('.time-series-chart-component')) {
    const range = chart.querySelector('.time-range-display'); const ticks = [...chart.querySelectorAll('.ia_timeAxis text')].map((x) => x.getBoundingClientRect().bottom);
    // The last label stands on the plot's right edge in one hour of three, half of it beyond: there has to be room at any hour.
    const plot = chart.querySelector('svg.ia_chartContainer'); const half = Math.max(0, ...[...chart.querySelectorAll('.ia_timeAxis text')].map((x) => x.getBoundingClientRect().width / 2));
    if (plot && seen(plot) && half > chart.getBoundingClientRect().right - plot.getBoundingClientRect().right + 1) out.push(`no room for the last label: ${where(chart)}`);
    if (range && seen(range) && ticks.length && Math.max(...ticks) > range.getBoundingClientRect().top + 2) out.push(`axis labels under the range: ${where(chart)}`);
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
    await becomes('Line chosen', () => t.chosen(page, ['Line Summary', 'Line']), ['Line']);
    await clean(page, 'a clean summary of one line');
    for (const interval of ['Shift', 'Hour']) {
      await t.choose(page, page.locator('.ia_dropdown:visible').nth(1), interval);
      await page.locator(`.ia_table:visible :text("${interval === 'Hour' ? 'Hour' : 'Shift Start'}")`).first().waitFor();
      await clean(page, `a clean summary of one line by ${interval.toLowerCase()}`);
    }
    await button(page, 'Line View').click();
    await page.getByText('Top Production').waitFor();
    await clean(page, 'a clean Line View of the past');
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
