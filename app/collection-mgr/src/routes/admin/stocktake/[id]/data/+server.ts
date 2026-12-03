import { changesSince, deviceSnapshot, StocktakeRuleError } from '#lib/server/stocktake.ts';
import { error, json } from '@sveltejs/kit';

/**
 * The stocktake list for the phone scan page, which keeps it for offline use.
 * ?since=<cursor> returns only objects recorded since that point, for everyone's progress.
 */
export async function GET({ params, url, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	try {
		const since = Number(url.searchParams.get('since'));
		const body = Number.isFinite(since) && since > 0 ? await changesSince(id, since) : await deviceSnapshot(id);
		return json(body, { headers: { 'cache-control': 'no-store' } });
	} catch (e) {
		if (e instanceof StocktakeRuleError) error(404, e.message);
		throw e;
	}
}
