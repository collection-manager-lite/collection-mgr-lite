/**
 * Reads the Settings, User fields form (shared by Add field and Edit field).
 */

import type { UserFieldInput } from '#lib/server/user-fields.ts';

/** The field form as typed, before the rules in user-fields.ts check it. */
export function readUserFieldForm(form: FormData): UserFieldInput {
	const text = (k: string) => String(form.get(k) ?? '');
	return {
		recordType: text('recordType'),
		section: text('section'),
		name: text('name'),
		description: text('description'),
		dataType: text('dataType'),
		choices: text('choices').split(/\r?\n/),
		required: form.get('required') === 'on',
		showOnWebsite: form.get('showOnWebsite') === 'on',
		showInApi: form.get('showInApi') === 'on',
		restricted: form.get('restricted') === 'on'
	};
}
