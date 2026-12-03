import { existsSync, readFileSync } from 'node:fs';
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
	vite: {
		cacheDir: process.env.SITE_CACHE_DIR ? `${process.env.SITE_CACHE_DIR}/vite` : undefined
	}
});
