/**
 * Service worker: lets the stocktake phone scan page open and work without a connection,
 * and lets browsers offer to install the staff app (with the manifest from
 * /admin/branding/manifest.webmanifest).
 *
 * It caches the app's own code files (they never change once built) and the scan page itself,
 * and never caches staff pages or their data, so they always come straight from the server.
 * When a staff page cannot be reached at all, it shows a short offline notice instead of the
 * browser's error page. Scans are kept by the page in the phone's storage and sent later.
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
		return;
	}

	// Any other staff page: always from the server, never kept. If the server cannot be reached,
	// say so plainly, which matters most when the app is installed and has no browser bar.
	if (req.mode === 'navigate' && (url.pathname === '/admin' || url.pathname.startsWith('/admin/'))) {
		event.respondWith(fetch(req).catch(() => offlinePage()));
	}
});

function offlinePage() {
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline</title><style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#0a0a0a}
@media (prefers-color-scheme:dark){body{background:#0a0a0a;color:#f5f5f5}}main{max-width:26rem;padding:1.5rem;text-align:center}
button{font:inherit;padding:.5rem 1rem;border-radius:.5rem;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}</style></head>
<body><main><h1 style="font-size:1.25rem">You are offline</h1><p>Collection records need a connection to the server. Check your Wi-Fi or mobile data, then try again.</p>
<p>Stocktake scan pages opened before still work offline.</p><button onclick="location.reload()">Try again</button></main></body></html>`;
	return new Response(html, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
