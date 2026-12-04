/**
 * Browser test of the stocktake scan page working offline, end to end, in Chromium.
 *
 * It starts the built app (run `npm run build` first) on port 4173 with sign in codes printed to
 * the console, signs in as a test person, opens a test stocktake's scan page from the link on the
 * stocktake page (as people do), then:
 *   1. goes offline and reloads: the scan page still opens from the phone's copy;
 *   2. records an object offline: it is shown as found, with 1 waiting;
 *   3. reloads offline again: the found object and the waiting scan are still there;
 *   4. goes online: the scan is sent once and the phone checks in with nothing waiting;
 *   5. records offline again, the stocktake is finished meanwhile, then online: the scan is
 *      answered as Arrived late and listed in the report, not counted.
 *
 * Needs a migrated database (DATABASE_URL, as the app uses), the other app variables
 * (BETTER_AUTH_SECRET, SETTINGS_ENCRYPTION_KEY) and Playwright with Chromium
 * (npx playwright install chromium). Adds test rows tagged E2E; nothing is deleted.
 *
 *   npm run build && npm run e2e:offline
 *
 * Skipped by a plain `npm test` (it needs a built app and a browser).
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PORT = Number(process.env.E2E_PORT || 4173);
const BASE = `http://localhost:${PORT}`;
const tag = `E2E${Date.now().toString(36).toUpperCase()}`;
const email = `${tag.toLowerCase()}@example.test`;


const step = (msg: string) => console.log(`\n[e2e] ${msg}`);
function check(ok: unknown, msg: string): asserts ok {
	if (!ok) throw new Error(`Check failed: ${msg}`);
	console.log(`[e2e]   ok: ${msg}`);
}

describe.skipIf(!process.env.E2E)('stocktake scan page offline (browser)', () => {
	it('opens, records and sends scans without a connection', { timeout: 180_000 }, async () => {
		// Playwright is not a dependency of the app: use the one installed on the machine.
		const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch(): Promise<any> } }; // eslint-disable-line @typescript-eslint/no-explicit-any
		// --- Test data ---------------------------------------------------------------
		process.env.DATABASE_URL ||= 'postgres://cml_app@localhost/collection?host=/var/run/postgresql';
		const { db } = await import('../src/lib/server/db.ts');
		const st = await import('../src/lib/server/stocktake.ts');
		const { sql } = await import('drizzle-orm');
		const q = async <T>(query: ReturnType<typeof sql>) => (await db().execute(query)) as unknown as T[];

		await q(sql`INSERT INTO setting (key, value) VALUES ('system', '{"setupComplete": true}'::jsonb)
			ON CONFLICT (key) DO UPDATE SET value = setting.value || '{"setupComplete": true}'::jsonb`);
		const userId = `user-${tag.toLowerCase()}`;
		await q(sql`INSERT INTO "user" (id, name, first_name, last_name, email, role, email_verified) VALUES (${userId}, 'Test Person', 'Test', 'Person', ${email}, 'admin', true)`);
		const [{ id: locationId }] = await q<{ id: number }>(sql`INSERT INTO location (code, name) VALUES (${tag}, ${`Shelf ${tag}`}) RETURNING id`);
		const numbers = [1, 2, 3].map((n) => `${tag}-${n}`);
		for (const n of numbers) await q(sql`INSERT INTO object (object_number, title, current_location_id) VALUES (${n}, ${`Test object ${n}`}, ${locationId})`);
		const started = await st.startStocktake({ locationId, includeSublocations: true, name: `Offline test ${tag}`, notes: null }, userId);
		const stocktakeId = started.id as number;
		const count = async (outcome?: string) =>
			(await q<{ n: number }>(sql`SELECT count(*)::int AS n FROM stocktake_event WHERE stocktake_id = ${stocktakeId} ${outcome ? sql`AND outcome = ${outcome}` : sql``}`))[0].n;

		// --- App ---------------------------------------------------------------------
		step(`Starting the built app on ${BASE}`);
		let log = '';
		const app = spawn(process.execPath, ['build'], {
			cwd: root,
			env: { ...process.env, PORT: String(PORT), ORIGIN: BASE, EMAIL_DEV_LOG: '1' },
			stdio: ['ignore', 'pipe', 'pipe']
		});
		app.stdout.on('data', (d) => (log += d));
		app.stderr.on('data', (d) => (log += d));
		const until = async (fn: () => Promise<boolean> | boolean, what: string, ms = 20_000) => {
			const end = Date.now() + ms;
			while (Date.now() < end) {
				if (await fn()) return;
				await new Promise((r) => setTimeout(r, 250));
			}
			throw new Error(`Timed out waiting for ${what}`);
		};

		const browser = await chromium.launch();
		try {
			await until(async () => (await fetch(`${BASE}/healthz`).catch(() => null))?.ok ?? false, 'the app to start');

			step('Signing in with an emailed code');
			const context = await browser.newContext({ viewport: { width: 400, height: 860 } });
			const page = await context.newPage();
			page.on('pageerror', (e: Error) => console.log('[page error]', e.message));
			page.on('console', (m: { type(): string; text(): string }) => m.type() === 'error' && console.log('[page console]', m.text()));
			await page.goto(`${BASE}/admin/signin`);
			await page.fill('input[name=email]', email);
			const before = log.length;
			await page.click('button[type=submit]');
			let code = '';
			await until(() => {
				const m = log.slice(before).match(/Subject:[^\n]*\n[\s\S]*?\b(\d{6})\b/);
				code = m?.[1] ?? '';
				return !!code;
			}, 'the sign in code');
			await page.fill('input[name=code]', code);
			await page.click('button[type=submit]');
			await page.waitForURL((u: URL) => !u.pathname.startsWith('/admin/signin'));

			step('Opening the scan page from the link on the stocktake page');
			await page.goto(`${BASE}/admin/stocktake/${stocktakeId}`);
			await page.getByRole('link', { name: 'Scan with phone' }).click();
			await page.waitForURL(`**/admin/stocktake/${stocktakeId}/scan`);
			await page.getByText('All saved').waitFor();
			const scanPath = `/admin/stocktake/${stocktakeId}/scan`;
			await until(
				() => page.evaluate(async (p: string) => !!(await caches.open('cml-scan').then((c) => c.match(p))) && !!(await caches.open('cml-scan').then((c) => c.match(`${p}/__data.json`))), scanPath),
				'the scan page to be kept for offline use'
			);
			check(true, 'scan page kept for offline use after opening it from a link inside the app');

			step('1. Offline reload');
			await context.setOffline(true);
			await page.reload();
			await page.getByRole('heading', { name: new RegExp(`Scan ${started.stocktakeNumber}`) }).waitFor();
			check(await page.getByText('Offline').first().isVisible(), 'scan page opens offline and shows Offline');

			step('2. Record an object offline');
			await page.fill('input[aria-label="Object number or accession number"]', numbers[0]);
			await page.press('input[aria-label="Object number or accession number"]', 'Enter');
			await page.getByText('1 waiting').first().waitFor();
			await page.locator('main section').first().filter({ hasText: /1\s*of 3/ }).waitFor({ timeout: 5000 });
			check(true, 'object counted as found on the phone');

			step('3. Reload while still offline');
			await page.reload();
			await page.getByText('1 waiting').first().waitFor();
			const progress = await page.locator('main section').first().innerText();
			check(/1\s*of 3/.test(progress), `found object still shown after reload (${progress.replace(/\s+/g, ' ').trim()})`);
			check((await count()) === 0, 'nothing reached the server while offline');

			step('4. Back online');
			await context.setOffline(false);
			await page.evaluate(() => window.dispatchEvent(new Event('online')));
			await page.getByText('All saved').waitFor({ timeout: 15_000 });
			check((await count('applied')) === 1, 'scan saved once on the server');
			const devices = await st.stocktakeDevices(stocktakeId);
			check(devices.length === 1 && devices[0].waiting === 0, 'phone checked in with nothing waiting');

			step('5. A scan that arrives after Finish');
			await context.setOffline(true);
			await page.evaluate(() => window.dispatchEvent(new Event('offline')));
			await page.fill('input[aria-label="Object number or accession number"]', numbers[1]);
			await page.press('input[aria-label="Object number or accession number"]', 'Enter');
			await page.getByText('1 waiting').first().waitFor();
			await st.finishStocktake(stocktakeId, userId);
			await context.setOffline(false);
			await page.evaluate(() => window.dispatchEvent(new Event('online')));
			await until(async () => (await count('late')) === 1, 'the late scan to arrive');
			const late = await st.lateScans(stocktakeId);
			check(late.length === 1 && late[0].missingHere, 'late scan listed for the report, its object still Missing');
			await page.getByRole('tab', { name: /My scans/ }).click();
			await page.getByText('Arrived late').first().waitFor();
			check(true, 'phone shows the scan as Arrived late');

			console.log('\n[e2e] PASSED: the stocktake scan page works offline');
		} catch (e) {
			console.error('[e2e] App log (last 3000 characters):\n', log.slice(-3000));
			throw e;
		} finally {
			await browser.close();
			// The app keeps open connections alive, so a polite stop can leave it running.
			app.kill('SIGKILL');
		}

	});
});
