import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	return { stocktake: await getSetting('stocktake') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const refreshSeconds = Number(form.get('refreshSeconds'));
		if (!Number.isInteger(refreshSeconds) || refreshSeconds < 5 || refreshSeconds > 600) return fail(400, { error: 'Refresh must be between 5 and 600 seconds.' });
		const on = (k: string) => form.get(k) === 'on';
		await saveSetting(
			'stocktake',
			{
				includeSublocations: on('includeSublocations'),
				partsWithWhole: on('partsWithWhole'),
				markMissing: on('markMissing'),
				updateCondition: on('updateCondition'),
				refreshSeconds,
				beep: on('beep'),
				vibrate: on('vibrate')
			},
			locals.user!.id
		);
		return { ok: 'Stocktake settings saved.' };
	}
};
