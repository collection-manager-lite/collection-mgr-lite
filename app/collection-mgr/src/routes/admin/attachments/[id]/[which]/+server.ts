/**
 * Serves an attachment's file or first page preview to signed in staff.
 */

import { attachmentFile } from '#lib/server/attachments.ts';
import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** Types that are safe to show in the browser; everything else downloads. */
const INLINE = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain']);

/**
 * Staff only attachment files (under /admin, so sign in is required).
 * /file sends the document, /preview its first page image. ?download=1 always downloads.
 */
export async function GET({ params, url, request, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || (params.which !== 'file' && params.which !== 'preview')) error(404, 'Not found');
	let file;
	try {
		file = await attachmentFile(id, params.which);
	} catch {
		error(404, 'Not found');
	}
	if (!file) error(404, 'There is no preview for this document.');
	const info = await stat(file.path).catch(() => null);
	if (!info) error(404, 'The file is missing from the media folder.');
	const etag = `"${file.etag}"`;
	const inline = INLINE.has(file.mime) && url.searchParams.get('download') !== '1';
	const headers: Record<string, string> = {
		'Content-Type': file.mime === 'text/plain' ? 'text/plain; charset=utf-8' : file.type,
		'Cache-Control': 'private, max-age=3600',
		ETag: etag,
		'X-Content-Type-Options': 'nosniff',
		'Content-Length': String(info.size)
	};
	// Uploaded files never run scripts in the app's name. (The browser's own PDF viewer needs plugins, so PDFs are left out.)
	if (file.mime !== 'application/pdf') headers['Content-Security-Policy'] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";
	if (file.filename) headers['Content-Disposition'] = `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.filename)}`;
	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
	return new Response(Readable.toWeb(createReadStream(file.path)) as ReadableStream, { headers });
}
