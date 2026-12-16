/**
 * Release notes for a GitHub Release, taken from the product site changelog.
 *
 * Purpose: one source of truth for release wording. The plain language entry in
 * app/product-site/src/data/changelog.ts (CLAUDE.md rule 14) becomes the GitHub
 * Release text, followed by the image to pull and links for upgrading.
 *
 * Logic: find the entry whose `versions` lists the given version; print its title
 * on the first line and the Markdown body after it. Fails when there is no entry,
 * so a release without a changelog entry is caught (the Team, 16 December 2026).
 *
 * Usage: node .github/scripts/release-notes.mjs 1.2.3 > notes.md
 * Needs Node 22.18 or newer, which strips the changelog's TypeScript types.
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const version = (process.argv[2] ?? '').replace(/^v/, '');
if (!version) {
	console.error('Usage: release-notes.mjs <version>');
	process.exit(2);
}
const { changelog } = await import(pathToFileURL(resolve('app/product-site/src/data/changelog.ts')).href);
const entry = changelog.find((e) => e.versions.includes(version));
if (!entry) {
	console.error(`No changelog entry lists ${version}. Add one to app/product-site/src/data/changelog.ts first (CLAUDE.md rule 14).`);
	process.exit(1);
}
const repo = 'collection-manager-lite/collection-mgr-lite';
console.log(entry.title);
console.log(`${entry.summary}

### Install or upgrade

\`\`\`
docker pull ghcr.io/${repo}:${version}
\`\`\`

See [Getting started](https://github.com/${repo}/blob/main/docs/getting-started.md) for a new install and [Install with Docker](https://github.com/${repo}/blob/main/docs/install.md) for upgrading. Every release is listed on the [Changelog](https://collection-mgr.dat3.app/changelog/).`);
