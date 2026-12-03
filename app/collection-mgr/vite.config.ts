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
			version: { pollInterval: 60_000 }
		})
	],
	test: {
		include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
		environment: 'node'
	}
});
