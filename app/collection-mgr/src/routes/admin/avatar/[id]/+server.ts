/**
 * Serves a person's profile picture to signed in staff.
 */

import { readAvatar } from '#lib/server/profiles.ts';
import { getUser } from '#lib/server/users.ts';
import { error } from '@sveltejs/kit';

/** Serves a staff profile picture. Signed in staff only: profiles are never public. */
export async function GET({ params, locals, url }) {
	if (!locals.user) error(401, 'Sign in first');
	const u = await getUser(params.id);
	if (!u?.image) error(404, 'No picture');
	try {
		const bytes = await readAvatar(u.id, u.image);
		return new Response(new Uint8Array(bytes), {
			headers: {
				'Content-Type': 'image/webp',
				// The address carries the file's hash, so a versioned request can be kept for a long time.
				'Cache-Control': url.searchParams.has('v') ? 'private, max-age=31536000, immutable' : 'private, no-cache',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	} catch {
		error(404, 'No picture');
	}
}
