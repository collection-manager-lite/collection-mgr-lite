import { addToGroup, CatalogueRuleError, getGroup, groupMembers, removeFromGroup, saveGroup, setGroupActive } from '#lib/server/catalogue.ts';
import { ids, optStr, str } from '#lib/server/page-data.ts';
import { error, fail } from '@sveltejs/kit';

const plural = (n: number) => `${n} object${n === 1 ? '' : 's'}`;

function groupId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Collection not found');
	return id;
}

export async function load({ params }) {
	const id = groupId(params);
	const group = await getGroup(id);
	if (!group) error(404, 'Collection not found');
	return { group, members: await groupMembers(id) };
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
		return run(async () => {
			await saveGroup(
				groupId(params),
				{
					name: str(form, 'name'),
					description: optStr(form, 'description'),
					acquisitionReference: optStr(form, 'acquisitionReference'),
					sourceName: optStr(form, 'sourceName'),
					visibility: v === 'public' ? 'public' : 'private'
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
