/**
 * Settings, Pick lists: add, rename, retire, restore and reorder pick list items (lookups.ts).
 */

import { addLookup, getLookups, LOOKUP_LISTS, LookupRuleError, moveLookup, renameLookup, setLookupActive, type LookupList } from '#lib/server/lookups.ts';
import { fail } from '@sveltejs/kit';

const LISTS = LOOKUP_LISTS.map((l) => l.list);

export async function load({ url }) {
	const p = url.searchParams.get('list') as LookupList | null;
	const list = p && LISTS.includes(p) ? p : 'object_type';
	const values = await getLookups([list]);
	return { lists: LOOKUP_LISTS, list, values: values[list] };
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof LookupRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	add: async ({ request, locals }) => {
		const form = await request.formData();
		const list = String(form.get('list')) as LookupList;
		if (!LISTS.includes(list)) return fail(400, { error: 'Unknown list.' });
		return run(() => addLookup(list, String(form.get('label') ?? ''), locals.user!.id), 'Value added.');
	},
	rename: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => renameLookup(Number(form.get('id')), String(form.get('label') ?? ''), locals.user!.id), 'Value renamed. Records using it show the new name.');
	},
	retire: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setLookupActive(Number(form.get('id')), false, locals.user!.id), 'Value retired. Old records keep it.');
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setLookupActive(Number(form.get('id')), true, locals.user!.id), 'Value restored.');
	},
	move: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => moveLookup(Number(form.get('id')), form.get('direction') === 'up' ? 'up' : 'down', locals.user!.id), 'Order changed.');
	}
};
