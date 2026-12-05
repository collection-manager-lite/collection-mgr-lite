/**
 * Serves a media file (original or a size) to signed in staff, with caching headers.
 */

import { mediaFile, SIZES, type SizeName } from '#lib/server/media.ts';
import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** Staff only media files (this route is under /admin, so sign in is required). */
export async function GET({ params, request, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	const size = params.size === 'original' ? 'original' : (SIZES as readonly string[]).includes(params.size) ? (params.size as SizeName) : null;
	if (!Number.isInteger(id) || !size) error(404, 'Not found');
	let file;
	try {
		file = await mediaFile(id, size);
	} catch {
		error(404, 'Not found');
	}
	const info = await stat(file.path).catch(() => null);
	if (!info) error(404, 'The file is missing from the media folder.');
	const etag = `"${file.etag}"`;
	const headers: Record<string, string> = {
		'Content-Type': file.type,
		'Cache-Control': 'private, max-age=3600',
		ETag: etag,
		'X-Content-Type-Options': 'nosniff'
	};
	if (file.filename && size === 'original') headers['Content-Disposition'] = `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`;
	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });

	// Byte ranges let audio and video players seek.
	const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
	if (range && (range[1] || range[2])) {
		const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
		const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
		if (start > end || start >= info.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
		const stream = Readable.toWeb(createReadStream(file.path, { start, end })) as ReadableStream;
		return new Response(stream, {
			status: 206,
			headers: { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': String(end - start + 1) }
		});
	}
	const stream = Readable.toWeb(createReadStream(file.path)) as ReadableStream;
	return new Response(stream, { headers: { ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': String(info.size) } });
}
