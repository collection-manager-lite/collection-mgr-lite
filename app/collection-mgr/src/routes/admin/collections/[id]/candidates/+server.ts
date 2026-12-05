/**
 * JSON search of objects that can be added to a collection group (the Add objects dialog).
 */

import { groupCandidates } from '#lib/server/catalogue.ts';
import { error, json } from '@sveltejs/kit';

/** Objects that could be added to a collection, for the "Add objects" picker. */
export async function GET({ params, url, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Not found');
	return json(await groupCandidates(id, url.searchParams.get('q') ?? ''));
}
