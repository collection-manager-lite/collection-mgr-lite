/**
 * Settings, User fields: the list of Admin defined fields on objects and collections, grouped by
 * page section, with reorder, retire and restore. Adding and editing a field is on its own page.
 */

import { allUserFields, moveUserField, setUserFieldActive, userFieldUsage, UserFieldRuleError } from '#lib/server/user-fields.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const fields = await allUserFields();
	const usage = await Promise.all(fields.map((f) => userFieldUsage(f)));
	return { fields: fields.map((f, i) => ({ ...f, usage: usage[i] })) };
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof UserFieldRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	move: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => moveUserField(String(form.get('code')), form.get('direction') === 'up' ? 'up' : 'down', locals.user!.id), 'Order changed.');
	},
	retire: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setUserFieldActive(String(form.get('code')), false, locals.user!.id), 'Field retired. Values already entered are kept.');
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setUserFieldActive(String(form.get('code')), true, locals.user!.id), 'Field restored.');
	}
};
