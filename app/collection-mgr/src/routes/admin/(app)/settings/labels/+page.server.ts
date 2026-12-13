/**
 * Settings, Labels: which label sheets show, the default sheet, printer adjustment and one
 * custom sheet.
 */

import { checkSheet, CUSTOM_SHEET_ID, LABEL_SHEETS } from '#lib/labels.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import type { LabelSheetSpec } from '@cml/db';
import { fail } from '@sveltejs/kit';

export async function load() {
	return { labels: await getSetting('labels'), sheets: LABEL_SHEETS };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const num = (k: string) => Number(String(form.get(k) ?? '').trim());
		const enabledSheets = LABEL_SHEETS.filter((s) => form.get(`sheet-${s.id}`) === 'on').map((s) => s.id);
		const custom: LabelSheetSpec = {
			name: String(form.get('custom-name') ?? '').trim().slice(0, 60),
			page: form.get('custom-page') === 'Letter' ? 'Letter' : 'A4',
			across: num('custom-across'),
			down: num('custom-down'),
			width: num('custom-width'),
			height: num('custom-height'),
			top: num('custom-top'),
			left: num('custom-left'),
			hPitch: num('custom-hPitch'),
			vPitch: num('custom-vPitch')
		};
		const problems = checkSheet(custom);
		if (custom.name && problems.length) return fail(400, { error: `Your own sheet: ${problems[0]}` });
		// A blank name turns your own sheet off. Its numbers are kept only if they are usable.
		const savedCustom = custom.name || problems.length === 0 ? custom : { ...(await getSetting('labels')).custom, name: '' };
		const usable = [...enabledSheets, ...(custom.name ? [CUSTOM_SHEET_ID] : [])];
		if (usable.length === 0) return fail(400, { error: 'Turn on at least one label sheet.' });
		const defaultSheet = String(form.get('defaultSheet') ?? '');
		if (!usable.includes(defaultSheet)) return fail(400, { error: 'The default sheet must be one that is turned on.' });
		const nudgeX = num('nudgeX');
		const nudgeY = num('nudgeY');
		if (![nudgeX, nudgeY].every((v) => Number.isFinite(v) && Math.abs(v) <= 10)) return fail(400, { error: 'Printer adjustment must be between -10 and 10 mm.' });
		await saveSetting(
			'labels',
			{
				defaultSheet,
				enabledSheets,
				custom: savedCustom,
				showTitle: form.get('showTitle') === 'on',
				showAccessionNumber: form.get('showAccessionNumber') === 'on',
				showQrCode: form.get('showQrCode') === 'on',
				showHazardIcon: form.get('showHazardIcon') === 'on',
				nudgeX,
				nudgeY
			},
			locals.user!.id
		);
		return { ok: 'Label settings saved.' };
	}
};
