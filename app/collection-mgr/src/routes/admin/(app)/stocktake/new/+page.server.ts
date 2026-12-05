/**
 * Start a stocktake from a location (and its sub-locations), warning when it overlaps an open one.
 */

import { locationOptions } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import { overlappingStocktakes, startStocktake, StocktakeRuleError } from '#lib/server/stocktake.ts';
import { optInt, optStr } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load({ url }) {
	const [locations, settings] = await Promise.all([locationOptions(), getSetting('stocktake')]);
	const pick = Number(url.searchParams.get('location')) || null;
	const inc = url.searchParams.has('sub') ? url.searchParams.get('sub') === '1' : settings.includeSublocations;
	const usable = locations.filter((l) => !l.onLoan);
	const chosen = usable.some((l) => l.id === pick) ? pick : null;
	return {
		locations: usable,
		locationId: chosen,
		includeSublocations: inc,
		overlap: chosen ? await overlappingStocktakes(chosen, inc) : []
	};
}

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		let id: number;
		try {
			const r = await startStocktake(
				{ locationId: optInt(form, 'locationId'), includeSublocations: form.get('includeSublocations') === 'on', name: optStr(form, 'name'), notes: optStr(form, 'notes') },
				locals.user!.id
			);
			id = r.id;
		} catch (e) {
			if (e instanceof StocktakeRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/stocktake/${id}`);
	}
};
