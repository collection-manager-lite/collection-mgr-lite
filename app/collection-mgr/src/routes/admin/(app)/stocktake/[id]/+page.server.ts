/**
 * One stocktake: progress, items, misplaced review, phones and the report. Actions tick objects
 * found, finish, cancel, review misplaced objects (bulk Update location), mark found and save
 * the name and notes.
 */

import { db, schema } from '#lib/server/db.ts';
import { displaySettings, ids, optInt, optStr, str } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import {
	cancelStocktake,
	finishStocktake,
	getStocktake,
	lateScans,
	locationInfo,
	markFound,
	recordEvents,
	reviewMisplaced,
	stocktakeDevices,
	stocktakeItems,
	stocktakePeople,
	StocktakeRuleError,
	totalsOf,
	unknownCodes,
	updateStocktakeDetails
} from '#lib/server/stocktake.ts';
import { locationScope } from '#lib/stocktake.ts';
import { error, fail } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';

function stocktakeId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	return id;
}

export async function load({ params }) {
	const id = stocktakeId(params);
	const rec = await getStocktake(id);
	if (!rec) error(404, 'Stocktake not found');
	const s = rec.stocktake;
	const [items, unknown, people, display, settings, info, history, devices, late] = await Promise.all([
		stocktakeItems(id),
		unknownCodes(id),
		stocktakePeople(id),
		displaySettings(),
		getSetting('stocktake'),
		locationInfo(),
		db()
			.select({ id: schema.auditLog.id, at: schema.auditLog.at, action: schema.auditLog.action, note: schema.auditLog.note, firstName: schema.user.firstName, lastName: schema.user.lastName })
			.from(schema.auditLog)
			.leftJoin(schema.user, eq(schema.user.id, schema.auditLog.userId))
			.where(and(eq(schema.auditLog.tableName, 'stocktake'), eq(schema.auditLog.recordId, String(id))))
			.orderBy(desc(schema.auditLog.at))
			.limit(50),
		stocktakeDevices(id),
		lateScans(id)
	]);
	const scope = locationScope(s.locationId, s.includeSublocations, info.parents)
		.map((lid) => ({ id: lid, path: info.labels.get(lid)?.path ?? '' }))
		.sort((a, b) => a.path.localeCompare(b.path));
	return {
		...rec,
		items,
		unknown,
		people,
		totals: totalsOf(items, unknown.length),
		display,
		refreshSeconds: settings.refreshSeconds,
		markMissing: settings.markMissing,
		waitingWarnHours: settings.waitingWarnHours,
		clockWarnMinutes: settings.clockWarnMinutes,
		devices,
		late,
		scope,
		history: history.map((h) => ({ ...h, at: h.at }))
	};
}

async function run(fn: () => Promise<string | Record<string, unknown>>) {
	try {
		const r = await fn();
		return typeof r === 'string' ? { ok: r } : r;
	} catch (e) {
		if (e instanceof StocktakeRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

const plural = (n: number, word = 'object') => `${n} ${word}${n === 1 ? '' : 's'}`;

export const actions = {
	/** Tick or untick objects on the list (one or many). */
	tick: async ({ request, params, locals }) => {
		const form = await request.formData();
		const objectIds = ids(form);
		const action = str(form, 'to') === 'not_found' ? 'not_found' : 'found';
		if (!objectIds.length) return fail(400, { error: 'Select at least one object.' });
		return run(async () => {
			const now = new Date().toISOString();
			const results = await recordEvents(
				stocktakeId(params),
				objectIds.map((objectId) => ({ clientId: crypto.randomUUID(), action, objectId, method: 'tick' as const, locationId: optInt(form, 'locationId'), happenedAt: now })),
				locals.user!.id
			);
			const applied = results.filter((r) => r.outcome === 'applied').length;
			const late = results.find((r) => r.outcome === 'late');
			if (late) throw new StocktakeRuleError(late.message);
			if (results.length === 1 && applied === 0) return results[0].message;
			return action === 'found' ? `${plural(applied)} marked as found.` : `${plural(applied)} no longer marked as found.`;
		});
	},
	finish: async ({ params, locals }) =>
		run(async () => {
			const r = await finishStocktake(stocktakeId(params), locals.user!.id);
			return `Stocktake finished: ${r.found} of ${r.expected} found${r.pending ? `, ${r.missingMarked} marked Missing` : ''}${r.misplaced ? `, ${plural(r.misplaced)} to review as misplaced` : ''}.`;
		}),
	cancel: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => {
			await cancelStocktake(stocktakeId(params), optStr(form, 'note'), locals.user!.id);
			return 'Stocktake cancelled. Nothing changed on any object.';
		});
	},
	review: async ({ request, params, locals }) => {
		const form = await request.formData();
		const decision = str(form, 'decision') === 'left' ? 'left' : 'moved';
		return run(async () => {
			const n = await reviewMisplaced(stocktakeId(params), ids(form), decision, locals.user!.id);
			return decision === 'moved' ? `${plural(n)} moved to where ${n === 1 ? 'it was' : 'they were'} found.` : `${plural(n)} left as recorded.`;
		});
	},
	/** An object marked Missing by this stocktake, whose late scan shows it was there after all. */
	markFound: async ({ request, params, locals }) => {
		const form = await request.formData();
		const objectId = optInt(form, 'objectId');
		if (!objectId) return fail(400, { error: 'Choose an object.' });
		const id = stocktakeId(params);
		return run(async () => {
			const rec = await getStocktake(id);
			await markFound(objectId, optInt(form, 'locationId'), `Found by a scan that arrived after ${rec?.stocktake.stocktakeNumber ?? 'the stocktake'} finished`, locals.user!.id);
			return 'Marked as found.';
		});
	},
	save: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => ((await updateStocktakeDetails(stocktakeId(params), { name: optStr(form, 'name'), notes: optStr(form, 'notes') }, locals.user!.id)) ? 'Details saved.' : 'Nothing changed.'));
	}
};

