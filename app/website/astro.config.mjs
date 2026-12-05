import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Hashes of the site's own inline scripts, read from the template sources (never from built
 * pages, so script that slipped into a record can never be listed). Template overrides in
 * /data/site-templates are copied over src before the build, so their scripts count too.
 */
function inlineScriptHashes(dir) {
	const out = new Set();
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name);
		if (e.isDirectory()) for (const h of inlineScriptHashes(p)) out.add(h);
		else if (e.name.endsWith('.astro')) {
			for (const m of readFileSync(p, 'utf8').matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)) {
				out.add(`sha256-${createHash('sha256').update(m[1]).digest('base64')}`);
			}
		}
	}
	return [...out];
}
import { defineConfig } from 'astro/config';

// The public website is a static site. Before each build the staff app writes
// site-data.json (Public records only, read through the public view, plus the
// branding and layout settings) and points SITE_DATA_FILE at it.
// For template development, `npm run dev` uses sample-data.json.
const dataFile = process.env.SITE_DATA_FILE || './sample-data.json';
const data = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, 'utf8')) : { site: {} };

let site;
let base = '/';
try {
	if (data.site?.siteUrl) {
		const u = new URL(data.site.siteUrl);
		site = u.origin;
		base = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
	}
} catch {
	// An unusable address is ignored; links stay relative to the site root.
}

export default defineConfig({
	output: 'static',
	site,
	base,
	trailingSlash: 'ignore',
	build: { format: 'directory' },
	outDir: process.env.SITE_OUT_DIR || './dist',
	cacheDir: process.env.SITE_CACHE_DIR || './node_modules/.astro',
	// Content Security Policy (security review M5, the Team, 5 December 2026): every page gets a
	// <meta> policy listing the hashes of its own scripts, so script slipped into a record can
	// never run. Pagefind search needs WebAssembly; styles stay inline for the branding colours.
	security: {
		csp: {
			directives: ["default-src 'self'", "img-src 'self' data: https:", "media-src 'self' https:", "object-src 'none'", "base-uri 'self'", "form-action 'self'"],
			scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"], hashes: inlineScriptHashes(new URL('./src', import.meta.url).pathname) },
			styleDirective: { resources: ["'self'", "'unsafe-inline'"] }
		}
	},
	vite: {
		cacheDir: process.env.SITE_CACHE_DIR ? `${process.env.SITE_CACHE_DIR}/vite` : undefined
	}
});
