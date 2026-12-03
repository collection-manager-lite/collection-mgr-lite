import { readEvent, recordEvents, StocktakeRuleError, type EventResult } from '#lib/server/stocktake.ts';
import { error, json } from '@sveltejs/kit';

/**
 * Scans and ticks sent by the phone scan page, in order, possibly after a time offline.
 * Each event carries a code made on the device, so sending the same batch again is safe.
 */
export async function POST({ params, request, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	const body = (await request.json().catch(() => null)) as { events?: unknown[] } | null;
	const raw = Array.isArray(body?.events) ? body.events.slice(0, 500) : [];
	const events = raw.map(readEvent);
	const valid = events.filter((e) => e !== null);
	try {
		const results = await recordEvents(id, valid, locals.user.id);
		const invalid: EventResult[] = raw
			.filter((_, i) => events[i] === null)
			.map((r) => ({
				clientId: String((r as { clientId?: unknown })?.clientId ?? ''),
				outcome: 'invalid',
				objectId: null,
				objectNumber: null,
				title: null,
				expected: null,
				result: null,
				message: 'This scan could not be read.'
			}));
		return json({ results: [...results, ...invalid] });
	} catch (e) {
		if (e instanceof StocktakeRuleError) error(404, e.message);
		throw e;
	}
}
