import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Development: load .env into process.env for server code. In production the
// container sets real environment variables.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter({ out: 'build' }),
			// Notice a new deploy within a minute, so open tabs reload instead of
			// asking for old code files that no longer exist.
			version: { pollInterval: 60_000 },
			// Content Security Policy for the staff app (security review M5, the Team, 5 December 2026).
			// Scripts only from this app, with a fresh nonce on each page; WebAssembly for the barcode
			// reader; workers for the PDF viewer. Styles stay inline for Svelte and the branding colours.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					// TODO(debt): inline styles are still allowed for Svelte and the branding colours (security review, Remaining risks).
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:'],
					'media-src': ['self', 'blob:'],
					'font-src': ['self', 'data:'],
					'connect-src': ['self'],
					'worker-src': ['self', 'blob:'],
					'frame-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			}
		})
	],
	test: {
		include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
		environment: 'node'
	}
});
