/**
 * Label sheets and layout maths for barcode and QR labels (Settings, Labels and the Labels
 * print page). Built in sheets are published Avery measurements; Admins pick which show and can
 * add one sheet of their own. See ADR 0010 for why preferences live in Settings.
 */

import type { LabelSettings, LabelSheetSpec } from '@cml/db';

/**
 * Label sheets the app knows how to print on. These are the published
 * measurements of each sheet (all in millimetres, measured from the top left
 * corner of the page), not preferences, so they live in code. Admins choose
 * which ones staff see, which is the default, and can add one sheet of their
 * own in Settings, Labels.
 */
export interface LabelSheet extends LabelSheetSpec {
	id: string;
	/** Product codes printed on the packet. */
	codes: string;
}

export const PAGE_SIZES = {
	A4: { width: 210, height: 297 },
	Letter: { width: 215.9, height: 279.4 }
} as const;

const IN = 25.4;

export const LABEL_SHEETS: LabelSheet[] = [
	{ id: 'L7160', codes: 'L7160 / J8160', name: '21 per sheet, 63.5 x 38.1 mm', page: 'A4', across: 3, down: 7, width: 63.5, height: 38.1, top: 15.15, left: 7.25, hPitch: 66, vPitch: 38.1 },
	{ id: 'L7159', codes: 'L7159 / J8159', name: '24 per sheet, 63.5 x 33.9 mm', page: 'A4', across: 3, down: 8, width: 63.5, height: 33.9, top: 12.9, left: 7.25, hPitch: 66, vPitch: 33.9 },
	{ id: 'L7161', codes: 'L7161 / J8161', name: '18 per sheet, 63.5 x 46.6 mm', page: 'A4', across: 3, down: 6, width: 63.5, height: 46.6, top: 8.7, left: 7.25, hPitch: 66, vPitch: 46.6 },
	{ id: 'L7163', codes: 'L7163 / J8163', name: '14 per sheet, 99.1 x 38.1 mm', page: 'A4', across: 2, down: 7, width: 99.1, height: 38.1, top: 15.15, left: 4.65, hPitch: 101.6, vPitch: 38.1 },
	{ id: 'L7651', codes: 'L7651 / J8651', name: '65 per sheet, 38.1 x 21.2 mm', page: 'A4', across: 5, down: 13, width: 38.1, height: 21.2, top: 10.7, left: 4.75, hPitch: 40.6, vPitch: 21.2 },
	{ id: 'L7656', codes: 'L7656', name: '84 per sheet, 46 x 11.1 mm', page: 'A4', across: 4, down: 21, width: 46, height: 11.1, top: 15.95, left: 5.95, hPitch: 50.7, vPitch: 12.7 },
	{ id: '5160', codes: '5160 / 8160 (US Letter)', name: '30 per sheet, 2-5/8 x 1 in', page: 'Letter', across: 3, down: 10, width: 2.625 * IN, height: 1 * IN, top: 0.5 * IN, left: 0.1875 * IN, hPitch: 2.75 * IN, vPitch: 1 * IN },
	{ id: '5163', codes: '5163 / 8163 (US Letter)', name: '10 per sheet, 4 x 2 in', page: 'Letter', across: 2, down: 5, width: 4 * IN, height: 2 * IN, top: 0.5 * IN, left: 0.15625 * IN, hPitch: 4.1875 * IN, vPitch: 2 * IN }
];

export const CUSTOM_SHEET_ID = 'custom';

/** Labels on one sheet. */
export const perSheet = (s: LabelSheetSpec) => s.across * s.down;

/** Problems with a sheet's measurements, such as labels running off the page. */
export function checkSheet(s: LabelSheetSpec): string[] {
	const out: string[] = [];
	const nums = [s.across, s.down, s.width, s.height, s.top, s.left, s.hPitch, s.vPitch];
	if (nums.some((n) => !Number.isFinite(n) || n < 0)) return ['Every measurement must be a number of 0 or more.'];
	if (!Number.isInteger(s.across) || !Number.isInteger(s.down) || s.across < 1 || s.down < 1 || s.across * s.down > 200)
		out.push('Labels across and down must be whole numbers, with at most 200 labels on a sheet.');
	if (s.width < 10 || s.height < 8) out.push('Labels must be at least 10 mm wide and 8 mm high to hold a barcode.');
	if (s.across > 1 && s.hPitch < s.width) out.push('The distance from one label to the next across must be at least the label width.');
	if (s.down > 1 && s.vPitch < s.height) out.push('The distance from one label to the next down must be at least the label height.');
	const page = PAGE_SIZES[s.page];
	if (page) {
		if (s.left + (s.across - 1) * s.hPitch + s.width > page.width + 0.5) out.push('The labels run off the right edge of the page.');
		if (s.top + (s.down - 1) * s.vPitch + s.height > page.height + 0.5) out.push('The labels run off the bottom of the page.');
	} else out.push('Choose A4 or US Letter.');
	return out;
}

/** The sheets staff can choose from, in catalogue order, with the custom sheet last. */
export function availableSheets(settings: LabelSettings): LabelSheet[] {
	const list = LABEL_SHEETS.filter((s) => settings.enabledSheets.includes(s.id));
	if (settings.custom.name.trim() && checkSheet(settings.custom).length === 0) {
		list.push({ ...settings.custom, id: CUSTOM_SHEET_ID, codes: settings.custom.name.trim(), name: `${perSheet(settings.custom)} per sheet, ${settings.custom.width} x ${settings.custom.height} mm` });
	}
	return list.length ? list : [LABEL_SHEETS[0]];
}

/** Where each label sits: which sheet, and its top left corner on that sheet. */
export function placeLabels(s: LabelSheetSpec, count: number, skip: number) {
	const n = perSheet(s);
	const out: { sheet: number; x: number; y: number }[] = [];
	for (let i = 0; i < count; i++) {
		const slot = i + skip;
		const onSheet = slot % n;
		out.push({ sheet: Math.floor(slot / n), x: s.left + (onSheet % s.across) * s.hPitch, y: s.top + Math.floor(onSheet / s.across) * s.vPitch });
	}
	return out;
}
