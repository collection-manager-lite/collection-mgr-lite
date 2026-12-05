/**
 * Printable stocktake report (save as PDF from the browser). Action `printed` records the print.
 */

import { audit } from '#lib/server/audit.ts';
import { getSettings } from '#lib/server/settings.ts';
import { getStocktake, lateScans, stocktakeItems, stocktakePeople, totalsOf, unknownCodes } from '#lib/server/stocktake.ts';
import { error, redirect } from '@sveltejs/kit';

/** A print ready stocktake report, for paper or Save as PDF. */
export async function load({ params, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	const rec = await getStocktake(id);
	if (!rec) error(404, 'Stocktake not found');
	const [items, unknown, late, people, { regional, branding }] = await Promise.all([stocktakeItems(id), unknownCodes(id), lateScans(id), stocktakePeople(id), getSettings('regional', 'branding')]);
	return {
		...rec,
		items: items.filter((i) => i.result),
		unknown,
		late,
		people,
		totals: totalsOf(items, unknown.length),
		org: { name: branding.orgName, hasLogo: !!branding.logoLight },
		dateFormat: regional.dateFormat,
		timeZone: regional.timeZone
	};
}

export const actions = {
	/** Record that the report was printed, for the stocktake's history. */
	printed: async ({ params, locals }) => {
		if (!locals.user) error(401, 'Sign in first.');
		await audit({ userId: locals.user.id, table: 'stocktake', recordId: Number(params.id), action: 'print' });
		return {};
	}
};
