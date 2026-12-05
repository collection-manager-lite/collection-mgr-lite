/**
 * Streams a full backup zip (database, media, template overrides) to an Admin.
 */

import { fullBackupStream } from '#lib/server/backups.ts';
import { error } from '@sveltejs/kit';

/** "Download full backup": the database, media and template overrides as one zip. Admin only (settings guard). */
export async function GET({ locals }) {
	if (locals.user?.role !== 'admin') error(403, 'Only Admins can download backups.');
	const { stream, filename } = await fullBackupStream(locals.user.id);
	return new Response(stream, {
		headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${filename}"`, 'cache-control': 'no-store' }
	});
}
