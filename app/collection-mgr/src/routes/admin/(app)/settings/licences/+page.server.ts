/**
 * Settings, Licences: rights statements (save, retire, restore), the default licence and the
 * licence source address.
 */

import { allRights, CatalogueRuleError, saveRights, setRightsActive } from '#lib/server/catalogue.ts';
import { optStr, str } from '#lib/server/page-data.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const [rights, licensing] = await Promise.all([allRights(true), getSetting('licensing')]);
	return { rights, licensing };
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof CatalogueRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const id = Number(form.get('id')) || null;
		return run(
			() => saveRights(id, { label: str(form, 'label'), licenceCode: optStr(form, 'licenceCode'), url: optStr(form, 'url'), holder: optStr(form, 'holder'), notes: optStr(form, 'notes') }, locals.user!.id),
			id ? 'Rights statement saved.' : 'Rights statement added.'
		);
	},
	retire: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setRightsActive(Number(form.get('id')), false, locals.user!.id), 'Rights statement retired. Media using it keep it.');
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setRightsActive(Number(form.get('id')), true, locals.user!.id), 'Rights statement restored.');
	},
	defaults: async ({ request, locals }) => {
		const form = await request.formData();
		const n = (k: string) => Number(form.get(k)) || null;
		await saveSetting('licensing', { defaultMediaRightsId: n('defaultMediaRightsId'), objectTextRightsId: n('objectTextRightsId') }, locals.user!.id);
		return { ok: 'Defaults saved.' };
	},
	source: async ({ request, locals }) => {
		const form = await request.formData();
		const url = str(form, 'sourceCodeUrl').trim();
		if (!/^https?:\/\/\S+$/i.test(url)) return fail(400, { error: 'Enter a full web address starting with https://' });
		await saveSetting('licensing', { sourceCodeUrl: url }, locals.user!.id);
		return { ok: 'Source code address saved.' };
	}
};
