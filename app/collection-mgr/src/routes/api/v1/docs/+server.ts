/**
 * Open API: a short human readable guide to the API, hidden while the API is off.
 */

import { apiRoute } from '#lib/server/api.ts';
import { getSettings } from '#lib/server/settings.ts';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A short human readable guide to the API, hidden while the API is off. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const { branding, api } = await getSettings('branding', 'api');
		const o = esc(event.url.origin);
		const org = esc(branding.orgName);
		const rows: [string, string][] = [
			['/api/v1/objects', 'Public objects, 20 a page. Add q, type, maker, collection, hasImages=true, updatedSince, sort (accession, updated or title), page and pageSize (up to 100).'],
			['/api/v1/objects/{number}', 'One object with its images, stories (Markdown and HTML) and documents.'],
			['/api/v1/collections', 'Public collections, with a link to their objects.'],
			['/api/v1/locations', 'Galleries and displays where public objects are on show.'],
			['/api/v1/media/{id}/{size}', 'Image files: thumb, medium or large' + ' (original when the collection shares originals).'],
			['/api/v1/attachments/{id}', 'Public documents, such as PDFs, and /preview for the first page.'],
			['/api/v1/iiif/{number}/manifest', 'A IIIF Presentation 3.0 manifest for an object with images, for IIIF viewers such as Mirador or Universal Viewer. /api/v1/iiif/collection lists them all.'],
			['/api/v1/dublin-core/{number}', 'An object as a Simple Dublin Core record, for library, archive and repository tools. JSON-LD by default; add format=xml (or send Accept: application/xml) for oai_dc XML. /api/v1/dublin-core lists them with the same search, filters and paging as /api/v1/objects.'],
			['/api/v1/openapi.json', 'The full description in OpenAPI 3.1, for tools and code generators.']
		];
		const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${org} open API</title>
<style>
:root{color-scheme:light dark;--fg:#1c2529;--muted:#5b6b72;--bg:#fafafa;--card:#fff;--line:#dfe5e8;--accent:#1D6A85}
@media (prefers-color-scheme:dark){:root{--fg:#e6eef1;--muted:#9fb1b8;--bg:#121719;--card:#1a2124;--line:#2c373b;--accent:#6cb8d4}}
body{font:16px/1.6 system-ui,sans-serif;margin:0;background:var(--bg);color:var(--fg)}
main{max-width:52rem;margin:0 auto;padding:2rem 1rem}
h1{font-size:1.6rem;margin:0 0 .25rem}p{margin:.5rem 0}.muted{color:var(--muted)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:.75rem;overflow:hidden;margin:1rem 0}
td{padding:.6rem .8rem;border-top:1px solid var(--line);vertical-align:top}tr:first-child td{border-top:0}
code{font:14px ui-monospace,monospace;overflow-wrap:anywhere}a{color:var(--accent)}
pre{background:var(--card);border:1px solid var(--line);border-radius:.75rem;padding:.8rem;overflow-x:auto}
</style></head><body><main>
<h1>${org} open API</h1>
<p class="muted">Read only data about the Public objects in this collection. It never includes valuations, contact details, staff notes or anything Private or Restricted.</p>
<table>${rows.map(([p, d]) => `<tr><td><code>${esc(p)}</code></td><td>${esc(d)}</td></tr>`).join('')}</table>
<h2>Try it</h2>
<pre><code>curl ${api.requireKey ? '-H "X-API-Key: YOUR_KEY" ' : ''}"${o}/api/v1/objects?q=teapot&amp;pageSize=5"</code></pre>
<h2>Fair use</h2>
<p>${api.requireKey ? 'Every request needs a key, sent in the <code>X-API-Key</code> header. Ask the collection for one.' : 'No key is needed. If the collection gave you a key, send it in the <code>X-API-Key</code> header for a higher limit.'}
Without a key you can make ${api.perMinute} requests a minute from one address; with a key, ${api.keyPerMinute}. The <code>X-RateLimit-Remaining</code> header shows what is left, and a 429 answer says how long to wait.</p>
<p>Respect the rights statement on each object and image when you reuse them. To harvest changes, use <code>sort=updated</code> with <code>updatedSince</code>.</p>
<p class="muted">Made with Collection Manager Lite. <a href="${o}/api/v1/openapi.json">OpenAPI description</a></p>
</main></body></html>`;
		return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', Vary: 'Host, X-Forwarded-Host' } });
	});
