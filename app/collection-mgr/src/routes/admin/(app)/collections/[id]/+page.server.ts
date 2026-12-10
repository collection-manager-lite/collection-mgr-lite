/**
 * One collection group: its details and members. Actions save, retire or restore the group and
 * add or remove member objects (parts move with their whole). User fields an Admin placed on
 * collections (Settings, User fields) are edited with the details.
 */

import { addToGroup, CatalogueRuleError, getGroup, groupMembers, MEMBER_SORTS, removeFromGroup, saveGroup, setGroupActive } from '#lib/server/catalogue.ts';
import { getSetting } from '#lib/server/settings.ts';
import { tableQuery } from '#lib/table.ts';
import { ids, optStr, str } from '#lib/server/page-data.ts';
import { error, fail } from '@sveltejs/kit';
import { userFieldsFor } from '#lib/server/user-fields.ts';
import { userFieldsFromForm } from '#lib/user-fields.ts';

const plural = (n: number) => `${n} object${n === 1 ? '' : 's'}`;

function groupId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Collection not found');
	return id;
}

export async function load({ params, url, locals }) {
	const id = groupId(params);
	const group = await getGroup(id);
	if (!group) error(404, 'Collection not found');
	const sp = url.searchParams;
	const t = tableQuery(sp, MEMBER_SORTS, (await getSetting('records')).pageSize);
	const members = await groupMembers(id, {
		...t,
		number: sp.get('number') ?? '',
		title: sp.get('title') ?? '',
		status: sp.get('status') ?? '',
		visibility: sp.get('visibility') ?? ''
	});
	return { group, members, userFields: await userFieldsFor('collection', locals.user?.role) };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (err) {
		if (err instanceof CatalogueRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	save: async ({ request, params, locals }) => {
		const form = await request.formData();
		const v = str(form, 'visibility');
		// Only the user fields this person sees are on the form; restricted and retired ones keep their values.
		const fields = userFieldsFromForm(form, await userFieldsFor('collection', locals.user?.role));
		if (fields.errors.length) return fail(400, { error: fields.errors.join(' ') });
		return run(async () => {
			await saveGroup(
				groupId(params),
				{
					name: str(form, 'name'),
					description: optStr(form, 'description'),
					acquisitionReference: optStr(form, 'acquisitionReference'),
					sourceName: optStr(form, 'sourceName'),
					visibility: v === 'public' ? 'public' : 'private',
					userFields: fields.values
				},
				locals.user!.id
			);
			return 'Collection saved.';
		});
	},
	retire: async ({ params, locals }) =>
		run(async () => {
			await setGroupActive(groupId(params), false, locals.user!.id);
			return 'Collection retired.';
		}),
	restore: async ({ params, locals }) =>
		run(async () => {
			await setGroupActive(groupId(params), true, locals.user!.id);
			return 'Collection restored.';
		}),
	add: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await addToGroup(groupId(params), ids(form), locals.user!.id))} added.`);
	},
	remove: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => {
			const { removed, skipped } = await removeFromGroup(groupId(params), ids(form), locals.user!.id);
			return `${plural(removed)} removed from the collection.${skipped ? ` ${plural(skipped)} not changed because exited records are read only.` : ''}`;
		});
	}
};
