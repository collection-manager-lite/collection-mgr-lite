/**
 * Settings, Stocktake: refresh interval and the offline warnings (waiting scans, phone clock,
 * days phones keep finished stocktakes).
 */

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
		const whole = (k: string, min: number, max: number) => {
			const n = Number(form.get(k));
			return Number.isInteger(n) && n >= min && n <= max ? n : null;
		};
		const phoneKeepDays = whole('phoneKeepDays', 0, 3650);
		const waitingWarnHours = whole('waitingWarnHours', 0, 720);
		const clockWarnMinutes = whole('clockWarnMinutes', 0, 1440);
		if (phoneKeepDays === null) return fail(400, { error: 'Days to keep on phones must be a whole number from 0 to 3650.' });
		if (waitingWarnHours === null) return fail(400, { error: 'Hours before warning about waiting scans must be a whole number from 0 to 720.' });
		if (clockWarnMinutes === null) return fail(400, { error: 'Minutes before warning about a phone clock must be a whole number from 0 to 1440.' });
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
				vibrate: on('vibrate'),
				phoneKeepDays,
				waitingWarnHours,
				clockWarnMinutes
			},
			locals.user!.id
		);
		return { ok: 'Stocktake settings saved.' };
	}
};
