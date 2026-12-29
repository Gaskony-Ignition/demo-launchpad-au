// What the install tool and the tests share: the gateway's own web UI, and a Perspective page that is ready.
// Every wait is on something the page shows, never on a length of time.
const path = require('path');
const { chromium } = require('./toolkit').playwright('gateway');

// The gateway serves a page with no controls on it to a user agent it does not know.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const STEP = 30000;

async function until(what, test, ms = STEP, every = 250) {
  const end = Date.now() + ms;
  for (;;) {
    const got = await test();
    if (got) return got;
    if (Date.now() > end) throw new Error(`${what}: not within ${ms / 1000} s`);
    await new Promise((r) => setTimeout(r, every));
  }
}

// A gateway nobody has logged into raises "Enable Quick Start" over the page, at a moment that depends on load.
// Its backdrop covers its own buttons, so the event is dispatched to the button itself.
async function dismissQuickStart(page) {
  const no = page.locator('button:has-text("No thanks"), button:has-text("start from scratch")').first();
  if (await no.isVisible().catch(() => false)) await no.dispatchEvent('click').catch(() => {});
}

async function press(page, locator, what) {
  await until(`click ${what}`, async () => {
    await dismissQuickStart(page);
    return locator.click({ timeout: 1500 }).then(() => true, () => false);
  }, 90000);
}

async function login(page, url, user, password) {
  await page.goto(`${url}/web/home`, { waitUntil: 'load', timeout: 60000 });
  await press(page, page.locator('text=Log In').first(), 'Log In');
  // Two pages: the password field appears once the name is accepted.
  const name = page.locator('input').first();
  await name.waitFor({ state: 'visible', timeout: STEP });
  await name.fill(user); await name.press('Enter');
  const pw = page.locator('input[type="password"]').first();
  await pw.waitFor({ state: 'visible', timeout: STEP });
  await pw.fill(password); await pw.press('Enter');
  await page.locator('text=Platform').first().waitFor({ state: 'visible', timeout: 60000 });
}

// Platform > Projects > Import Project. Returns the zip's name; throws the gateway's own words if it refuses.
async function importProject(page, { name, file, overwrite }) {
  await press(page, page.locator('text=Platform').first(), 'Platform');
  await press(page, page.locator('text=Projects').first(), 'Projects');
  await press(page, page.locator('button:has-text("Import Project")').first(), 'Import Project');
  const modal = page.locator('.MuiModal-root').last();
  await modal.locator('#project-file-id-input').setInputFiles(file);
  // React controlled input: fill() leaves its state empty.
  const box = modal.locator('#project-name-id-input');
  await box.click(); await box.fill(''); await box.pressSequentially(name, { delay: 20 });
  if (overwrite) await modal.locator('#allow-overwrite-id').click();
  const go = modal.locator('button:has-text("Import")').last();
  await until(`${name}: Import enabled`, () => go.isEnabled().catch(() => false));
  await go.click();
  await until(`${name}: import finished`, async () => {
    if (!(await modal.isVisible().catch(() => false))) return true;
    const said = [await modal.innerText().catch(() => ''),
      ...await page.locator('.MuiSnackbar-root, [role=alert]').allInnerTexts().catch(() => [])].join('\n');
    const why = said.split('\n').find((l) => /already in use|not empty|failed|error/i.test(l));
    if (why) throw new Error(`${name}: the gateway refused the import: ${said.replace(/\s+/g, ' ').slice(0, 300)}`);
    return false;
  }, 120000);
  await page.locator(`[data-row-id="${name}"]`).first().waitFor({ state: 'visible', timeout: STEP });
  return path.basename(file);
}

// Platform > Projects > Scan File System, for a project put in the projects folder by hand (Edge refuses an import).
async function scanProjects(page, url) {
  if (!/\/platform\/system\/projects/.test(page.url())) await page.goto(`${url}/app/platform/system/projects`, { waitUntil: 'load' });
  await press(page, page.locator('button:has-text("Scan File System")').first(), 'Scan File System');
  const ask = page.locator('.MuiModal-root').last();
  await ask.locator('button:has-text("Scan File System")').click();
  await ask.waitFor({ state: 'hidden', timeout: 120000 });
}

const clientUrl = (url, project, route) => `${url}/data/perspective/client/${project}${route}`;

// Open a project page and return once its view is drawn, its websocket is up and no binding is still pending.
async function openPage(page, url, project, route, ms = 90000) {
  await page.goto(clientUrl(url, project, route), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await settled(page, ms);
}

// The banner "No Connection to Gateway" stays in the page, off screen or transparent, once the websocket is up.
async function settled(page, ms = 60000) {
  await until('the page to finish drawing', () => page.evaluate(() => {
    const seen = (e) => {
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight
        && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    if (document.querySelectorAll('[data-component-path]').length < 5) return false;
    const banner = [...document.querySelectorAll('div')].filter((e) => !e.children.length && e.textContent.trim() === 'No Connection to Gateway');
    return ![...banner, ...document.querySelectorAll('.ia_qualityOverlay--pending, .ia-loading-spinner')].some(seen);
  }).catch(() => false), ms);
}

// The Setup card's transcript: the shortest element that holds the closing line.
const transcript = (page, closing) => page.evaluate((re) => {
  const hits = [...document.querySelectorAll('div,span,p')].filter((e) => new RegExp(re).test(e.innerText || ''))
    .sort((a, b) => a.innerText.length - b.innerText.length);
  return hits.length ? hits[0].innerText.trim() : '';
}, closing);

module.exports = { chromium, UA, STEP, until, press, login, importProject, scanProjects, openPage, settled, transcript, clientUrl, dismissQuickStart };
