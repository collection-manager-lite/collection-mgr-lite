/**
 * Receives queued scans and check ins from phones (offline outbox). Safe to resend: events
 * already recorded are ignored.
 */

import { checkIn, readCheckIn, readEvent, recordEvents, StocktakeRuleError, type EventResult } from '#lib/server/stocktake.ts';
import { error, json } from '@sveltejs/kit';

/**
 * Scans and ticks sent by the phone scan page, in order, possibly after a time offline.
 * Each event carries a code made on the device, so sending the same batch again is safe.
 *
 * The phone also checks in with each request (device: its code, how many scans it still holds
 * besides this batch, the oldest of them and its clock offset), even with no scans to send, so
 * the stocktake page can warn before Finish while phones still hold scans.
 */
export async function POST({ params, request, locals }) {
	if (!locals.user) error(401, 'Sign in first.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	const body = (await request.json().catch(() => null)) as { events?: unknown[]; device?: unknown } | null;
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
		const device = readCheckIn(body?.device, request.headers.get('user-agent'));
		if (device) {
			// Scans from this batch the server could not save are still on the phone.
			const failed = results.filter((r) => r.outcome === 'failed').length;
			await checkIn(id, locals.user.id, { ...device, waiting: device.waiting + failed }).catch((e) => console.error('[stocktake] check in failed', e));
		}
		return json({ results: [...results, ...invalid], serverTime: new Date().toISOString() });
	} catch (e) {
		if (e instanceof StocktakeRuleError) error(404, e.message);
		throw e;
	}
}
