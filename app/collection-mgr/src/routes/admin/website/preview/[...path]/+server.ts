/**
 * Staff preview of the current website build, even while the public website is switched off.
 */

import { previewFile } from '#lib/server/site.ts';
import { error, redirect } from '@sveltejs/kit';

// Site pages end in a slash and files do not; serve both as they are.
export const trailingSlash = 'ignore';

/** Staff preview of the current build. Works while the Public website switch is off. */
export async function GET({ params, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const file = await previewFile(params.path ?? '', '/admin/website/preview');
	if (!file) error(404, 'Not in the published website. Publish the website first.');
	return new Response(file.body as BodyInit, {
		headers: { 'content-type': file.type, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
	});
}
