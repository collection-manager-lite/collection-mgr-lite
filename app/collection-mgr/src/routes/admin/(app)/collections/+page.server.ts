/**
 * Collections list (collection groups). Action `save` creates a new group.
 */

import { allGroups, CatalogueRuleError, saveGroup } from '#lib/server/catalogue.ts';
import { optStr, str } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const showRetired = url.searchParams.get('retired') === '1';
	return { groups: await allGroups(showRetired), showRetired };
}

export const actions = {
	/** Add a collection. Editing, retiring and objects live on the collection's own page. */
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const v = str(form, 'visibility');
		try {
			const id = await saveGroup(
				null,
				{
					name: str(form, 'name'),
					description: optStr(form, 'description'),
					acquisitionReference: optStr(form, 'acquisitionReference'),
					sourceName: optStr(form, 'sourceName'),
					visibility: v === 'public' ? 'public' : 'private'
				},
				locals.user!.id
			);
			return { ok: 'Collection added.', id };
		} catch (err) {
			if (err instanceof CatalogueRuleError) return fail(400, { error: err.message });
			throw err;
		}
	}
};
