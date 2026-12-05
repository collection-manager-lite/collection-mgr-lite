/**
 * Downloads the current website build as a zip (Admin only, when switched on in Settings, Website).
 */

import { getSetting } from '#lib/server/settings.ts';
import { zipCurrentBuild } from '#lib/server/site.ts';
import { error, redirect } from '@sveltejs/kit';

/** "Download built site": a zip of the current build, for hosting elsewhere. Admin only, behind its feature switch. */
export async function GET({ locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	if (locals.user.role !== 'admin') error(403, 'Only Admins can download the built website.');
	if (!(await getSetting('features')).builtSiteDownload) error(404, 'Built site download is switched off in Settings, Website.');
	const zip = await zipCurrentBuild();
	if (!zip) error(404, 'Publish the website first.');
	return new Response(zip.stream, {
		headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${zip.filename}"`, 'cache-control': 'no-store' }
	});
}
