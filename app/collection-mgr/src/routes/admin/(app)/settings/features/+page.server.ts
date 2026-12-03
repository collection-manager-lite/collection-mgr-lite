import { getSetting, saveSetting } from '#lib/server/settings.ts';

export async function load() {
	return { features: await getSetting('features') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const auto = String(form.get('autoPublish') ?? 'off');
		await saveSetting(
			'features',
			{
				publicWebsite: form.get('publicWebsite') === 'on',
				autoPublish: auto === 'nightly' || auto === 'after-changes' ? auto : 'off',
				autoPublishDelayMinutes: Math.max(5, Math.min(1440, Number(form.get('autoPublishDelayMinutes') ?? 30) || 30)),
				openApi: form.get('openApi') === 'on',
				builtSiteDownload: form.get('builtSiteDownload') === 'on',
				emailReminders: form.get('emailReminders') === 'on'
			},
			locals.user!.id
		);
		return { ok: 'Features saved. Changes apply straight away.' };
	}
};
