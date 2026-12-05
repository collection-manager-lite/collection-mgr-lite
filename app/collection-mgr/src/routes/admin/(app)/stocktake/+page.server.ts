/**
 * Stocktake list: open and finished stocktakes, and how many objects are marked Missing.
 */

import { displaySettings } from '#lib/server/page-data.ts';
import { listStocktakes, missingCount } from '#lib/server/stocktake.ts';

export async function load() {
	const [rows, missing, display] = await Promise.all([listStocktakes(), missingCount(), displaySettings()]);
	return { rows, missing, display };
}
