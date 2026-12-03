import { defineConfig } from 'astro/config';

// The public website is a static site. In Phase 2 the staff app writes
// branding and layout settings to site.config.json before each build, and
// pages read only Public records through the shared public view.
export default defineConfig({
	output: 'static',
	outDir: process.env.SITE_OUT_DIR || './dist'
});
