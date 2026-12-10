/**
 * Settings, User fields, Add field. The database gives the new field its permanent code (UF-0001).
 */

import { addUserField, UserFieldRuleError } from '#lib/server/user-fields.ts';
import { readUserFieldForm } from '../form.ts';
import { fail, redirect } from '@sveltejs/kit';

export const actions = {
	default: async ({ request, locals }) => {
		let code: string;
		try {
			code = await addUserField(readUserFieldForm(await request.formData()), locals.user!.id);
		} catch (err) {
			if (err instanceof UserFieldRuleError) return fail(400, { error: err.message });
			throw err;
		}
		redirect(303, `/admin/settings/user-fields?saved=${encodeURIComponent(`Field ${code} added.`)}`);
	}
};
