/**
 * Serves the light or dark logo from Settings, Branding (public, so sign in can show it).
 */

import { readLogo } from '#lib/server/branding-files.ts';
import { getSetting } from '#lib/server/settings.ts';
import { error } from '@sveltejs/kit';

/** Serves the uploaded logo. Public, because the sign in page shows it. */
export async function GET({ params }) {
	const b = await getSetting('branding');
	const rel = params.mode === 'dark' ? b.logoDark : params.mode === 'light' ? b.logoLight : null;
	if (!rel) error(404, 'No logo');
	try {
		const { bytes, type } = await readLogo(rel);
		return new Response(new Uint8Array(bytes), {
			headers: {
				'Content-Type': type,
				'Cache-Control': 'public, max-age=86400',
				// Uploaded SVGs are shown as images only, never as active documents.
				'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
				'X-Content-Type-Options': 'nosniff'
			}
		});
	} catch {
		error(404, 'No logo');
	}
}
