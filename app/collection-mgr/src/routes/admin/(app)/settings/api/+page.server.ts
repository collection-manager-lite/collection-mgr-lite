/**
 * Settings, Open API: the switch, per minute limits, and API keys (create shows the key once;
 * revoke keeps the row).
 */

import { createApiKey, listApiKeys, revokeApiKey } from '#lib/server/api.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { getSettings, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const [{ api, features }, keys, display] = await Promise.all([getSettings('api', 'features'), listApiKeys(), displaySettings()]);
	return {
		api,
		apiOn: features.openApi,
		origin: url.origin,
		display,
		keys: keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, note: k.note, active: k.active, requestCount: k.requestCount, lastUsedAt: k.lastUsedAt, createdAt: k.createdAt, revokedAt: k.revokedAt }))
	};
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const perMinute = Math.round(Number(form.get('perMinute')));
		const keyPerMinute = Math.round(Number(form.get('keyPerMinute')));
		if (!Number.isFinite(perMinute) || perMinute < 1 || perMinute > 10000) return fail(400, { error: 'Requests a minute without a key must be between 1 and 10000.' });
		if (!Number.isFinite(keyPerMinute) || keyPerMinute < 1 || keyPerMinute > 100000) return fail(400, { error: 'Requests a minute with a key must be between 1 and 100000.' });
		await saveSetting('api', { requireKey: form.get('requireKey') === 'on', perMinute, keyPerMinute }, locals.user!.id);
		return { ok: 'Open API settings saved.' };
	},
	toggle: async ({ request, locals }) => {
		const on = (await request.formData()).get('openApi') === 'on';
		await saveSetting('features', { openApi: on }, locals.user!.id);
		return { ok: on ? 'Open API switched on. It answers straight away.' : 'Open API switched off. Every API address now answers "not found".' };
	},
	create: async ({ request, locals }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim().slice(0, 100);
		const note = String(form.get('note') ?? '').trim().slice(0, 500) || null;
		if (!name) return fail(400, { error: 'Give the key a name, such as who it is for.' });
		const { key } = await createApiKey(name, note, locals.user!.id);
		return { ok: `Key made for ${name}.`, newKey: key, newKeyName: name };
	},
	revoke: async ({ request, locals }) => {
		const id = Number((await request.formData()).get('id'));
		if (!(await revokeApiKey(id, locals.user!.id))) return fail(400, { error: 'That key was not found or is already revoked.' });
		return { ok: 'Key revoked. Requests using it are now refused.' };
	}
};
