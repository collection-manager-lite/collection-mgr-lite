// Captures the desktop and phone screenshots in this folder from a running
// copy of the staff app. See README.md for the steps.
//
//   cd docs/screenshots && npm i --no-save playwright-core
//   BASE=https://192.168.68.100 node capture.mjs sample.user@example.org
//
// It asks for a sign in code by email, then waits for you to type the code.
// CHROMIUM sets the browser to use (default /usr/bin/chromium).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE ?? 'https://192.168.68.100';
const EMAIL = process.argv[2];
const ONLY = process.argv[3];
const OUT = dirname(fileURLToPath(import.meta.url));
const OBJ = 'OBJ-000015'; // object used for object screens
const ST = '1'; // ST-000001, used for stocktake screens
if (!EMAIL) throw new Error('Give the email address of the sample user to sign in as.');

const desktop = [
  ['dashboard', '/admin'],
  ['dashboard-dark', '/admin', { dark: true }],
  ['objects-list', '/admin/objects'],
  ['object-record', `/admin/objects/${OBJ}`],
  ['object-edit', `/admin/objects/${OBJ}/edit`],
  ['object-media', `/admin/objects/${OBJ}?tab=media`],
  ['object-stories', `/admin/objects/${OBJ}?tab=stories`],
  ['object-location', `/admin/objects/${OBJ}?tab=location`],
  ['object-history', `/admin/objects/${OBJ}?tab=history`],
  ['object-help', `/admin/objects/${OBJ}`, { help: true }],
  ['collection', '/admin/collections/1'],
  ['stocktake-list', '/admin/stocktake'],
  ['stocktake', `/admin/stocktake/${ST}`],
  ['stocktake-print', `/admin/stocktake/${ST}/print`],
  ['labels', '/admin/labels?ids=15,1,2,4,5,6'],
  ['object-hazard-warning', `/admin/objects/${OBJ}`],
  ['object-edit-handling', `/admin/objects/${OBJ}/edit`, { scrollTo: '#hazardNote' }],
  ['settings-hazard-types', '/admin/settings/pick-lists?list=hazard'],
  ['labels-hazard', '/admin/labels?ids=15,8,16,1,2,6'],
  ['import', '/admin/import'],
  ['locations', '/admin/locations'],
  ['website-publish', '/admin/website'],
  ['open-api', '/admin/settings/api'],
  ['settings-branding', '/admin/settings/branding'],
  ['help-centre', '/admin/help'],
  ['website-home', '/', { site: true }],
  ['website-object', `/objects/${OBJ}/`, { site: true }]
];
const phone = [
  ['phone-dashboard', '/admin'],
  ['phone-menu', '/admin', { click: '[aria-label="Open menu"]' }],
  ['phone-objects', '/admin/objects'],
  ['phone-object', `/admin/objects/${OBJ}`],
  ['phone-object-dark', `/admin/objects/${OBJ}`, { dark: true }],
  ['phone-stocktake', `/admin/stocktake/${ST}`],
  ['phone-scan', `/admin/stocktake/${ST}/scan`],
  ['phone-help', `/admin/objects/${OBJ}`, { help: true }],
  ['phone-website-object', `/objects/${OBJ}/`, { site: true }]
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', headless: true });

// Sign in once with an emailed code and keep the session for every shot.
const login = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await login.newPage();
await page.goto(BASE + '/admin/signin', { waitUntil: 'networkidle' });
await page.fill('#email', EMAIL);
await page.click('form:has(#email) button[type=submit]');
await page.waitForSelector('#code');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const code = (await rl.question(`Sign in code sent to ${EMAIL}: `)).replace(/\D/g, '');
rl.close();
await page.fill('#code', code);
await page.click('form:has(#code) button[type=submit]');
await page.waitForURL((u) => !u.pathname.includes('signin'));
const state = await login.storageState();
await login.close();

async function shoot(kind, [name, path, opt = {}]) {
  if (ONLY && ONLY !== name) return;
  const size =
    kind === 'desktop'
      ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }
      : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const ctx = await browser.newContext({
    ...size,
    ignoreHTTPSErrors: true,
    colorScheme: opt.dark ? 'dark' : 'light',
    storageState: opt.site ? undefined : state,
    timezoneId: 'Australia/Sydney',
    locale: 'en-AU'
  });
  const p = await ctx.newPage();
  try {
    await p.goto(BASE + path, { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    if (opt.help) await p.locator('button[aria-label^="Help:"]').first().click();
    if (opt.click) await p.locator(opt.click).first().click();
    if (opt.scrollTo) await p.locator(opt.scrollTo).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(1200);
    mkdirSync(join(OUT, kind), { recursive: true });
    await p.screenshot({ path: join(OUT, kind, `${name}.png`) });
    console.log('ok', kind, name);
  } catch (e) {
    console.log('FAILED', kind, name, e.message.split('\n')[0]);
  }
  await ctx.close();
}
for (const s of desktop) await shoot('desktop', s);
for (const s of phone) await shoot('phone', s);
await browser.close();
