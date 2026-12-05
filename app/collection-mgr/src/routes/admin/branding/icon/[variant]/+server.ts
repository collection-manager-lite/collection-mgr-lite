/**
 * Serves an installable app icon in one size (public, so the manifest works before sign in).
 */

import { appIcon, isIconVariant } from '#lib/server/app-icon.ts';
import { getSetting } from '#lib/server/settings.ts';
import { error } from '@sveltejs/kit';

/** App icons for installing the staff app. Public, because browsers fetch them without signing in. */
export async function GET({ params }) {
	const variant = params.variant.replace(/\.png$/, '');
	if (!isIconVariant(variant)) error(404, 'No such icon');
	const png = await appIcon(await getSetting('branding'), variant);
	return new Response(new Uint8Array(png), {
		headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' }
	});
}
