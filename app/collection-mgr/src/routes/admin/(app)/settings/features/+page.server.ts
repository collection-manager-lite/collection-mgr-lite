/**
 * Settings, Features: staff only switches such as the weekly reminder email.
 */

import { getSetting, saveSetting } from '#lib/server/settings.ts';

export async function load() {
	return { features: await getSetting('features') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		await saveSetting(
			'features',
			{
				// The website switches are saved from Settings, Website and the open API switch from Settings, Open API.
				emailReminders: form.get('emailReminders') === 'on',
				reminderDay: Math.max(0, Math.min(6, Math.round(Number(form.get('reminderDay') ?? 1)) || 0)),
				reminderHour: Math.max(0, Math.min(23, Math.round(Number(form.get('reminderHour') ?? 8)) || 0))
			},
			locals.user!.id
		);
		return { ok: 'Features saved. Changes apply straight away.' };
	}
};
