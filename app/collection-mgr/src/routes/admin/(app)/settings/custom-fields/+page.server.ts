/**
 * Settings, Custom fields: labels for the three text and two date fields, and whether each shows
 * on the website. A field without a label stays hidden.
 */

import { getSetting, saveSetting } from '#lib/server/settings.ts';
import type { CustomFieldSettings } from '@cml/db';

const KEYS = ['text1', 'text2', 'text3', 'date1', 'date2'] as const;

export async function load() {
	return { fields: await getSetting('customFields') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const patch = {} as CustomFieldSettings;
		for (const k of KEYS) {
			patch[k] = {
				label: String(form.get(`${k}-label`) ?? '').trim().slice(0, 60),
				hint: String(form.get(`${k}-hint`) ?? '').trim().slice(0, 200),
				showOnWebsite: form.get(`${k}-web`) === 'on'
			};
		}
		await saveSetting('customFields', patch, locals.user!.id);
		return { ok: 'Custom fields saved.' };
	}
};
