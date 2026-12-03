import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { syncLiveLink } from '#lib/server/site.ts';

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
				autoPublishHour: Math.max(0, Math.min(23, Math.round(Number(form.get('autoPublishHour') ?? 2)) || 0)),
				openApi: form.get('openApi') === 'on',
				builtSiteDownload: form.get('builtSiteDownload') === 'on',
				emailReminders: form.get('emailReminders') === 'on',
				reminderDay: Math.max(0, Math.min(6, Math.round(Number(form.get('reminderDay') ?? 1)) || 0)),
				reminderHour: Math.max(0, Math.min(23, Math.round(Number(form.get('reminderHour') ?? 8)) || 0))
			},
			locals.user!.id
		);
		// The website goes up or down with its switch.
		await syncLiveLink().catch((e) => console.error('[features] live link:', e.message));
		return { ok: 'Features saved. Changes apply straight away.' };
	}
};
