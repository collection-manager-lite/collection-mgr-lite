/**
 * Downloads one stored backup file to an Admin; recorded in the change history.
 */

import { audit } from '#lib/server/audit.ts';
import { backupPath, readBackup } from '#lib/server/backups.ts';
import { error } from '@sveltejs/kit';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** Download one file from the backups folder. Admin only (settings guard). */
export async function GET({ locals, params }) {
	if (locals.user?.role !== 'admin') error(403, 'Only Admins can download backups.');
	const path = backupPath(params.name);
	const file = readBackup(params.name);
	if (!path || !file) error(404, 'That backup file was not found.');
	const { size } = await stat(path);
	await audit({ userId: locals.user.id, table: 'backup', recordId: params.name, action: 'download' });
	return new Response(Readable.toWeb(file) as ReadableStream, {
		headers: {
			'content-type': params.name.endsWith('.zip') ? 'application/zip' : 'application/gzip',
			'content-length': String(size),
			'content-disposition': `attachment; filename="${params.name}"`,
			'cache-control': 'no-store'
		}
	});
}
