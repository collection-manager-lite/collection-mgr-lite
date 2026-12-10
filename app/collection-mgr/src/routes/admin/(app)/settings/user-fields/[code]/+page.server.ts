/**
 * Settings, User fields, one field: change its name, description, section, choices and switches.
 */

import { getUserField, updateUserField, userFieldUsage, UserFieldRuleError } from '#lib/server/user-fields.ts';
import { readUserFieldForm } from '../form.ts';
import { error, fail, redirect } from '@sveltejs/kit';

export async function load({ params }) {
	const field = await getUserField(params.code);
	if (!field) error(404, `There is no user field ${params.code}.`);
	return { field, usage: await userFieldUsage(field) };
}

export const actions = {
	default: async ({ request, params, locals }) => {
		try {
			await updateUserField(params.code, readUserFieldForm(await request.formData()), locals.user!.id);
		} catch (err) {
			if (err instanceof UserFieldRuleError) return fail(400, { error: err.message });
			throw err;
		}
		redirect(303, `/admin/settings/user-fields?saved=${encodeURIComponent('Field saved.')}`);
	}
};
