/**
 * JSON search of objects for the story editor's object picker.
 */

import { storyObjectSearch } from '#lib/server/stories.ts';
import { error, json } from '@sveltejs/kit';

/** Objects a new story can be written about, for the object picker on the Stories page. */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	return json(await storyObjectSearch(url.searchParams.get('q') ?? ''));
}
