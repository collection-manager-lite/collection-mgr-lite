/**
 * Service worker: lets the stocktake phone scan page open and work without a connection.
 *
 * It caches the app's own code files (they never change once built) and the scan page itself,
 * and leaves every other request alone, so staff pages and the public website always come
 * straight from the server. Scans are kept by the page in the phone's storage and sent later.
 * Browsers only run service workers on HTTPS addresses (or localhost).
 */
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE = `cml-${version}`;
const CODE = [...immutable, ...assets].map((f) => f.path);
const CODE_SET = new Set(CODE);
const SCAN_PAGE = /^\/admin\/stocktake\/\d+\/scan\/?$/;
// The small data file the scan page asks for as it starts (who is signed in, branding).
const SCAN_DATA = /^\/admin\/stocktake\/\d+\/scan\/__data\.json$/;

/** From the server when it can be reached, otherwise the copy kept last time (or another stocktake's). */
async function networkThenKept(req: Request, path: string, pattern: RegExp, offline: () => Response): Promise<Response> {
	const cache = await caches.open(CACHE);
	try {
		const res = await fetch(req);
		// Only keep a real answer, never a redirect to sign in.
		if (res.ok && !res.redirected && pattern.test(new URL(res.url).pathname)) await cache.put(path, res.clone());
		return res;
	} catch {
		const same = await cache.match(path);
		if (same) return same;
		// Any stocktake's copy will do: the page reads its stocktake from the address.
		for (const key of await cache.keys()) if (pattern.test(new URL(key.url).pathname)) return (await cache.match(key))!;
		return offline();
	}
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
			for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
			await self.clients.claim();
		})()
	);
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	// Built code files: from the cache first, they never change.
	if (CODE_SET.has(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(req)));
		return;
	}

	// The scan page and its start up data: from the server when it can be reached, otherwise the copy kept last time.
	if (SCAN_PAGE.test(url.pathname) && req.mode === 'navigate') {
		event.respondWith(
			networkThenKept(req, url.pathname, SCAN_PAGE, () =>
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
	}
});
