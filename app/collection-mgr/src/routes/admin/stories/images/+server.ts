/**
 * JSON list of an object's images for choosing a story's featured image.
 */

import { storyImages } from '#lib/server/stories.ts';
import { error, json } from '@sveltejs/kit';

/** An object's images, to choose a story's featured image on the Stories page. */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(url.searchParams.get('object'));
	if (!Number.isInteger(id) || id < 1) error(404, 'Not found');
	return json(await storyImages(id));
}
