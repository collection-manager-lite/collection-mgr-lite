/**
 * Settings, Pick lists: add, rename, retire, restore and reorder pick list items (lookups.ts).
 * Lists with notes (Hazard types) also save each item's handling note.
 */

import { addLookup, getLookups, LOOKUP_LISTS, LOOKUP_NOTE_MAX, LookupRuleError, moveLookup, renameLookup, setLookupActive, type LookupList } from '#lib/server/lookups.ts';
import { fail } from '@sveltejs/kit';

const LISTS = LOOKUP_LISTS.map((l) => l.list);

export async function load({ url }) {
	const p = url.searchParams.get('list') as LookupList | null;
	const list = p && LISTS.includes(p) ? p : 'object_type';
	const values = await getLookups([list]);
	return { lists: LOOKUP_LISTS, list, values: values[list], noteMax: LOOKUP_NOTE_MAX };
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
		const note = form.has('note') ? String(form.get('note') ?? '') : undefined;
		return run(() => addLookup(list, String(form.get('label') ?? ''), locals.user!.id, note), 'Value added.');
	},
	rename: async ({ request, locals }) => {
		const form = await request.formData();
		// Lists with notes (hazard types) send the note with the name; others leave it alone.
		const note = form.has('note') ? String(form.get('note') ?? '') : undefined;
		return run(
			() => renameLookup(Number(form.get('id')), String(form.get('label') ?? ''), locals.user!.id, note),
			note === undefined ? 'Value renamed. Records using it show the new name.' : 'Value saved. Records using it show the change.'
		);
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
