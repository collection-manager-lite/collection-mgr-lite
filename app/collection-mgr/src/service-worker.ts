/**
 * Service worker: lets the stocktake phone scan page open and work without a connection,
 * and lets browsers offer to install the staff app (with the manifest from
 * /admin/branding/manifest.webmanifest).
 *
 * It caches the app's own code files (they never change once built) and the scan page itself,
 * and never caches other staff pages or their data, so they always come straight from the server.
 * When a staff page cannot be reached at all, it shows a short offline notice instead of the
 * browser's error page. Scans are kept by the page in the phone's storage and sent later, by the
 * page or, where the browser allows it (Chrome and Android), by this worker in the background.
 * Browsers only run service workers on HTTPS addresses (or localhost).
 *
 * Two kinds of cache:
 * - cml-<version>: the code files of one release.
 * - cml-scan: the scan page and its start up data, kept across releases. Each copy notes the
 *   release it came from, and that release's code is kept until no kept page needs it, so a
 *   phone that goes offline straight after an update can still open the scan page.
 */
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { deviceId, eventsFor, getMeta, keptStocktakeLabels, keptStocktakes, putEvent, sendableBy, sendWaiting } from '#lib/stocktake-offline.ts';

const CACHE = `cml-${version}`;
const SCAN_CACHE = 'cml-scan';
const VERSION_HEADER = 'x-cml-version';
const CODE = [...immutable, ...assets].map((f) => f.path);
const CODE_SET = new Set(CODE);
const SCAN_PAGE = /^\/admin\/stocktake\/\d+\/scan\/?$/;
// The small data file the scan page asks for as it starts (branding).
const SCAN_DATA = /^\/admin\/stocktake\/\d+\/scan\/__data\.json$/;
const SEND_TAG = 'cml-stocktake-send';

/** A copy of a response marked with the release it came from. */
async function stamped(res: Response): Promise<Response> {
	const headers = new Headers(res.headers);
	headers.set(VERSION_HEADER, version);
	return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers });
}

/** Only keep a real answer, never a redirect to sign in or an error. */
function keepable(res: Response, pattern: RegExp) {
	return res.ok && !res.redirected && pattern.test(new URL(res.url).pathname);
}

/** From the server when it can be reached, otherwise the copy kept last time (or another stocktake's). */
async function networkThenKept(req: Request, path: string, pattern: RegExp, offline: () => Response): Promise<Response> {
	const cache = await caches.open(SCAN_CACHE);
	try {
		const res = await fetch(req);
		if (keepable(res, pattern)) await cache.put(path, await stamped(res.clone()));
		return res;
	} catch {
		const same = await cache.match(path);
		if (same) return same;
		// Any stocktake's copy will do: the page reads its stocktake from the address.
		for (const key of await cache.keys()) if (pattern.test(new URL(key.url).pathname)) return (await cache.match(key))!;
		return offline();
	}
}

/**
 * Keep a scan page and its data for offline use. Called when the page asks (it may have been
 * opened from a link inside the app, which never loads the page itself through this worker) and
 * when a new release starts, so kept pages use the new code.
 */
async function keepScanPage(path: string): Promise<boolean> {
	if (!SCAN_PAGE.test(path)) return false;
	const page = path.replace(/\/$/, '');
	const cache = await caches.open(SCAN_CACHE);
	try {
		const [html, data] = await Promise.all([fetch(page, { credentials: 'same-origin' }), fetch(`${page}/__data.json`, { credentials: 'same-origin' })]);
		if (!keepable(html, SCAN_PAGE) || !keepable(data, SCAN_DATA)) return false;
		await cache.put(page, await stamped(html));
		await cache.put(`${page}/__data.json`, await stamped(data));
		return true;
	} catch {
		return false;
	}
}

/** Delete the code of old releases that no kept scan page still needs. */
async function tidyCode() {
	const scan = await caches.open(SCAN_CACHE);
	const needed = new Set([CACHE]);
	for (const key of await scan.keys()) {
		const v = (await scan.match(key))?.headers.get(VERSION_HEADER);
		if (v) needed.add(`cml-${v}`);
	}
	for (const key of await caches.keys()) if (key.startsWith('cml-') && key !== SCAN_CACHE && !needed.has(key)) await caches.delete(key);
}

/** Scan pages kept by releases before cml-scan existed sat in that release's code cache: move them. */
async function adoptOldCopies() {
	const scan = await caches.open(SCAN_CACHE);
	for (const name of await caches.keys()) {
		if (!name.startsWith('cml-') || name === SCAN_CACHE || name === CACHE) continue;
		const old = await caches.open(name);
		for (const key of await old.keys()) {
			const path = new URL(key.url).pathname;
			if (!SCAN_PAGE.test(path) && !SCAN_DATA.test(path)) continue;
			if (await scan.match(path)) continue;
			const res = await old.match(key);
			if (!res) continue;
			const headers = new Headers(res.headers);
			headers.set(VERSION_HEADER, name.slice(4));
			await scan.put(path, new Response(await res.blob(), { status: res.status, headers }));
		}
	}
}

/** Bring every kept scan page up to this release, where the server can be reached. */
async function refreshKept() {
	const scan = await caches.open(SCAN_CACHE);
	const pages = (await scan.keys()).map((k) => new URL(k.url).pathname).filter((p) => SCAN_PAGE.test(p));
	await Promise.allSettled(pages.map((p) => keepScanPage(p)));
}

/** Send waiting scans for every stocktake on the phone, as the person who last opened the scan page. */
async function sendAllWaiting() {
	const user = await getMeta<{ id: string }>('currentUser');
	if (!user) return;
	const device = await deviceId().catch(() => null);
	let offline = false;
	for (const k of await keptStocktakes()) {
		if (!k.waiting) continue;
		const pending = (await eventsFor(k.id)).filter((e) => sendableBy(e, user.id));
		if (!pending.length) continue;
		const out = await sendWaiting(k.id, pending, { device, save: putEvent });
		if (out.reach.kind === 'offline') offline = true;
		for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'stocktake-sent', stocktakeId: k.id });
	}
	// Throwing asks the browser to try again later.
	if (offline) throw new Error('offline');
}

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await cache.addAll(CODE);
			await self.skipWaiting();
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			await self.clients.claim();
			await adoptOldCopies();
			await refreshKept();
			await tidyCode();
		})()
	);
});

self.addEventListener('message', (event) => {
	const data = event.data as { type?: string; path?: string } | null;
	if (data?.type === 'keep-scan-page' && data.path) {
		event.waitUntil((async () => (await keepScanPage(data.path!)) && (await tidyCode()))());
	}
});

self.addEventListener('sync', (event) => {
	const e = event as ExtendableEvent & { tag?: string };
	if (e.tag === SEND_TAG) e.waitUntil(sendAllWaiting());
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	// Built code files: from the cache first, they never change. Older releases' files are
	// looked up too, for a scan page kept from before an update.
	if (CODE_SET.has(url.pathname) || url.pathname.startsWith('/_app/immutable/')) {
		event.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(req)));
		return;
	}

	// The scan page and its start up data: from the server when it can be reached, otherwise the copy kept last time.
	if (SCAN_PAGE.test(url.pathname) && req.mode === 'navigate') {
		event.respondWith(
			networkThenKept(req, url.pathname.replace(/\/$/, ''), SCAN_PAGE, () =>
				new Response('You are offline, and this phone has not opened the scan page before. Open it once while online.', {
					status: 503,
					headers: { 'content-type': 'text/plain; charset=utf-8' }
				})
			)
		);
		return;
	}
	if (SCAN_DATA.test(url.pathname)) {
		event.respondWith(networkThenKept(req, url.pathname, SCAN_DATA, () => Response.error()));
		return;
	}

	// Any other staff page: always from the server, never kept. If the server cannot be reached,
	// say so plainly, which matters most when the app is installed and has no browser bar.
	if (req.mode === 'navigate' && (url.pathname === '/admin' || url.pathname.startsWith('/admin/'))) {
		event.respondWith(fetch(req).catch(() => offlinePage()));
	}
});

/** Scan pages kept on this phone, for the offline notice (an installed app may start offline). */
async function keptScanLinks(): Promise<string> {
	const scan = await caches.open(SCAN_CACHE);
	const ids = (await scan.keys())
		.map((k) => new URL(k.url).pathname.match(/^\/admin\/stocktake\/(\d+)\/scan$/)?.[1])
		.filter((x): x is string => !!x);
	if (!ids.length) return '<p>Stocktake scan pages opened before still work offline.</p>';
	const labels = await keptStocktakeLabels().catch(() => new Map<number, string>());
	const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
	const links = ids.map((n) => `<li style="margin:.5rem 0"><a href="/admin/stocktake/${n}/scan">${esc(labels.get(Number(n)) || `Stocktake ${n}`)}</a></li>`).join('');
	return `<p>These stocktake scan pages work offline on this device:</p><ul style="list-style:none;padding:0">${links}</ul>`;
}

async function offlinePage() {
	const kept = await keptScanLinks().catch(() => '<p>Stocktake scan pages opened before still work offline.</p>');
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline</title><style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#0a0a0a}
@media (prefers-color-scheme:dark){body{background:#0a0a0a;color:#f5f5f5}}main{max-width:26rem;padding:1.5rem;text-align:center}
button{font:inherit;padding:.5rem 1rem;border-radius:.5rem;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}</style></head>
<body><main><h1 style="font-size:1.25rem">You are offline</h1><p>Collection records need a connection to the server. Check your Wi-Fi or mobile data, then try again.</p>
${kept}<button onclick="location.reload()">Try again</button></main></body></html>`;
	return new Response(html, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
