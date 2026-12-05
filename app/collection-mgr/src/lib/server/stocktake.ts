/**
 * Stocktake (Spectrum: Inventory), simplified.
 *
 * A stocktake covers a location and, by default, its sub-locations. Starting it takes a
 * snapshot of the objects recorded there (the expected list). Staff then record objects as
 * found by scanning labels on a phone (online or offline) or ticking the list. Every scan or
 * tick is stored as its own event with a code made on the device, so resends count once and,
 * when people disagree about an object, the action that happened latest wins.
 *
 * Finishing marks expected objects that were not found as Missing (a flag beside the status),
 * clears Missing on objects that were found, and applies conditions picked during the check.
 * Misplaced objects (found away from their recorded location) are reviewed: moved to where
 * they were found, or left as recorded. Nothing is ever deleted; a stocktake that should not
 * count is cancelled and kept.
 *
 * TODO(debt): This module is large and getting hard to review; split it by concern when next touched (docs/SECURITY-REVIEW.md, Technical debt 6).
 */
import { formatSequenceNumber } from '#lib/numbering.ts';
import { dayIn } from '#lib/format.ts';
import {
	clampHappenedAt,
	codeKey,
	conditionChanges,
	isMisplaced,
	itemResult,
	locationScope,
	newerWins,
	parseScanCode,
	type ItemResult,
	type StocktakeAction,
	type StocktakeMethod,
	type StocktakeReview,
	type StocktakeStatus
} from '#lib/stocktake.ts';
import { and, asc, desc, eq, gt, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { audit } from './audit';
import { db, schema } from './db';
import { allLocations } from './locations';
import { getSetting, getSettings } from './settings';

const st = schema.stocktake;
const si = schema.stocktakeItem;
const se = schema.stocktakeEvent;
const o = schema.object;

/** Thrown when a stocktake change breaks a rule; routes show its message to the person. */
export class StocktakeRuleError extends Error {}

const LIVE_STATUSES = ['received', 'under_review', 'accessioned'] as const;
const METHODS: StocktakeMethod[] = ['scan', 'photo', 'typed', 'tick', 'whole'];

const clean = (v: string | null | undefined, max = 2000) => v?.trim().slice(0, max) || null;

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export interface LocationInfo {
	parents: Map<number, number | null>;
	labels: Map<number, { name: string; path: string; code: string }>;
}

/** Every location's parent and display path, for scope and misplaced checks. */
export async function locationInfo(): Promise<LocationInfo> {
	const rows = await allLocations();
	const parents = new Map(rows.map((r) => [r.id, r.parentId]));
	const byId = new Map(rows.map((r) => [r.id, r]));
	const labels = new Map<number, { name: string; path: string; code: string }>();
	for (const r of rows) {
		const names: string[] = [];
		let cur: typeof r | undefined = r;
		const seen = new Set<number>();
		while (cur && !seen.has(cur.id)) {
			names.unshift(cur.name);
			seen.add(cur.id);
			cur = cur.parentId != null ? byId.get(cur.parentId) : undefined;
		}
		labels.set(r.id, { name: r.name, path: names.join(' > '), code: r.code });
	}
	return { parents, labels };
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function nextStocktakeNumber(): Promise<string> {
	const { stocktakePrefix, stocktakeDigits } = await getSetting('numbering');
	for (;;) {
		const [{ n }] = (await db().execute(sql`SELECT nextval('stocktake_number_seq')::int AS n`)) as unknown as { n: number }[];
		const num = formatSequenceNumber(stocktakePrefix, stocktakeDigits, n);
		const taken = await db().select({ id: st.id }).from(st).where(eq(st.stocktakeNumber, num));
		if (!taken.length) return num;
	}
}

export interface StartInput {
	locationId: number | null;
	includeSublocations: boolean;
	name: string | null;
	notes: string | null;
}

async function scopeFor(locationId: number, includeSublocations: boolean, info?: LocationInfo) {
	const li = info ?? (await locationInfo());
	return locationScope(locationId, includeSublocations, li.parents);
}

/** Open stocktakes whose locations overlap the given one, for a warning on the start page. */
export async function overlappingStocktakes(locationId: number, includeSublocations: boolean) {
	const info = await locationInfo();
	const mine = new Set(await scopeFor(locationId, includeSublocations, info));
	const open = await db().select({ id: st.id, number: st.stocktakeNumber, locationId: st.locationId, inc: st.includeSublocations }).from(st).where(eq(st.status, 'open'));
	return open.filter((x) => locationScope(x.locationId, x.inc, info.parents).some((id) => mine.has(id))).map((x) => ({ id: x.id, number: x.number }));
}

/** Start a stocktake of a location and its sub-locations, listing the objects expected there. */
export async function startStocktake(input: StartInput, userId: string) {
	if (!input.locationId) throw new StocktakeRuleError('Choose the location to check.');
	const [loc] = await db().select({ id: schema.location.id, active: schema.location.active, name: schema.location.name }).from(schema.location).where(eq(schema.location.id, input.locationId));
	if (!loc?.active) throw new StocktakeRuleError('Choose an active location.');
	const { onLoanLocationId } = await getSetting('loans');
	if (onLoanLocationId && loc.id === onLoanLocationId) throw new StocktakeRuleError('Objects at On loan are with borrowers. Choose a location in your building.');
	const scope = (await scopeFor(loc.id, input.includeSublocations)).filter((id) => id !== onLoanLocationId);
	const stocktakeNumber = await nextStocktakeNumber();
	const row = await db().transaction(async (tx) => {
		const [created] = await tx
			.insert(st)
			.values({
				stocktakeNumber,
				name: clean(input.name, 200),
				notes: clean(input.notes, 5000),
				locationId: loc.id,
				includeSublocations: input.includeSublocations,
				startedBy: userId,
				createdBy: userId,
				updatedBy: userId
			})
			.returning({ id: st.id, stocktakeNumber: st.stocktakeNumber });
		// Snapshot: the objects recorded in these locations right now.
		await tx.execute(sql`
			INSERT INTO "stocktake_item" (stocktake_id, object_id, expected, expected_location_id)
			SELECT ${created.id}, o.id, true, o.current_location_id
			FROM "object" o
			WHERE o.status IN ('received', 'under_review', 'accessioned')
				AND o.current_location_id IN (${sql.join(scope.length ? scope.map((id) => sql`${id}`) : [sql`NULL`], sql`, `)})
		`);
		return created;
	});
	const [{ n }] = (await db().execute(sql`SELECT count(*)::int AS n FROM "stocktake_item" WHERE stocktake_id = ${row.id}`)) as unknown as { n: number }[];
	await audit({
		userId,
		table: 'stocktake',
		recordId: row.id,
		action: 'create',
		changes: { stocktakeNumber: { before: null, after: stocktakeNumber }, location: { before: null, after: loc.name }, expected: { before: null, after: n } }
	});
	return { ...row, expected: n };
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

const starter = alias(schema.user, 'starter');
const finisher = alias(schema.user, 'finisher');

/** One stocktake with its location, items and totals, or null. */
export async function getStocktake(id: number) {
	const [row] = await db()
		.select({
			stocktake: st,
			locationName: schema.location.name,
			startedByName: sql<string | null>`${starter.firstName} || ' ' || ${starter.lastName}`,
			finishedByName: sql<string | null>`${finisher.firstName} || ' ' || ${finisher.lastName}`
		})
		.from(st)
		.innerJoin(schema.location, eq(schema.location.id, st.locationId))
		.leftJoin(starter, eq(starter.id, st.startedBy))
		.leftJoin(finisher, eq(finisher.id, sql`coalesce(${st.finishedBy}, ${st.cancelledBy})`))
		.where(eq(st.id, id));
	if (!row) return null;
	const info = await locationInfo();
	return { ...row, locationPath: info.labels.get(row.stocktake.locationId)?.path ?? row.locationName };
}

async function stocktakeRow(id: number) {
	const [row] = await db().select().from(st).where(eq(st.id, id));
	if (!row) throw new StocktakeRuleError('Stocktake not found.');
	return row;
}

const finder = alias(schema.user, 'finder');
const condition = alias(schema.lookup, 'cond');

export interface ItemRow {
	itemId: number;
	objectId: number;
	objectNumber: string;
	accessionNumber: string | null;
	accessionSortKey: string | null;
	title: string;
	parentId: number | null;
	status: string;
	primaryMediaId: number | null;
	expected: boolean;
	expectedLocationId: number | null;
	currentLocationId: number;
	currentLocation: string | null;
	foundAt: Date | null;
	foundByName: string | null;
	foundLocationId: number | null;
	foundLocation: string | null;
	method: StocktakeMethod | null;
	conditionId: number | null;
	conditionLabel: string | null;
	note: string | null;
	review: StocktakeReview | null;
	reviewedAt: Date | null;
	missingAt: Date | null;
	lastEventId: number | null;
	misplaced: boolean;
	result: ItemResult | null;
}

/** Every object in a stocktake with its result. Objects unticked after being found unexpectedly are left out. */
export async function stocktakeItems(id: number, opts: { since?: number } = {}): Promise<ItemRow[]> {
	const s = await stocktakeRow(id);
	const info = await locationInfo();
	const rows = await db()
		.select({
			itemId: si.id,
			objectId: o.id,
			objectNumber: o.objectNumber,
			accessionNumber: o.accessionNumber,
			accessionSortKey: o.accessionSortKey,
			title: o.title,
			parentId: o.parentId,
			status: o.status,
			primaryMediaId: sql<number | null>`(SELECT m.id FROM "media" m WHERE m.object_id = "object"."id" AND m.is_primary AND m.active LIMIT 1)`,
			expected: si.expected,
			expectedLocationId: si.expectedLocationId,
			currentLocationId: o.currentLocationId,
			foundAt: si.foundAt,
			foundByName: sql<string | null>`${finder.firstName} || ' ' || ${finder.lastName}`,
			foundLocationId: si.foundLocationId,
			method: si.method,
			conditionId: si.conditionId,
			conditionLabel: condition.label,
			note: si.note,
			review: si.review,
			reviewedAt: si.reviewedAt,
			missingAt: o.missingAt,
			lastEventId: si.lastEventId
		})
		.from(si)
		.innerJoin(o, eq(o.id, si.objectId))
		.leftJoin(finder, eq(finder.id, si.foundBy))
		.leftJoin(condition, eq(condition.id, si.conditionId))
		.where(and(eq(si.stocktakeId, id), opts.since ? gt(si.lastEventId, opts.since) : undefined))
		.orderBy(asc(o.accessionSortKey), asc(o.objectNumber));
	return rows.map((r) => {
		const found = !!r.foundAt;
		const misplaced = found && !r.review && isMisplaced(r.currentLocationId, r.foundLocationId, info.parents);
		return {
			...r,
			currentLocation: info.labels.get(r.currentLocationId)?.path ?? null,
			foundLocation: r.foundLocationId ? (info.labels.get(r.foundLocationId)?.path ?? null) : null,
			misplaced,
			result: itemResult({ expected: r.expected, found, misplaced, review: r.review }, s.status)
		};
	});
}

export interface Totals {
	expected: number;
	found: number;
	inPlace: number;
	misplaced: number;
	toReview: number;
	pending: number;
	unknown: number;
}

/** Count the expected, found, misplaced, to review and pending items. */
export function totalsOf(items: ItemRow[], unknown: number): Totals {
	const t: Totals = { expected: 0, found: 0, inPlace: 0, misplaced: 0, toReview: 0, pending: 0, unknown };
	for (const i of items) {
		if (i.expected) t.expected++;
		if (i.expected && i.foundAt) t.found++;
		if (i.result === 'found') t.inPlace++;
		if (i.result === 'misplaced') t.misplaced++;
		if (i.misplaced) t.toReview++;
		if (i.result === 'pending' || i.result === 'missing') t.pending++;
	}
	return t;
}

/** Scans that matched no object, grouped by code. */
export async function unknownCodes(id: number) {
	return (await db().execute(sql`
		SELECT e.code, count(*)::int AS times, max(e.happened_at) AS last_at,
			(SELECT u.first_name || ' ' || u.last_name FROM "user" u WHERE u.id = (array_agg(e.user_id ORDER BY e.happened_at DESC))[1]) AS last_by
		FROM "stocktake_event" e
		WHERE e.stocktake_id = ${id} AND e.outcome = 'unknown'
		GROUP BY e.code ORDER BY max(e.happened_at) DESC
	`)) as unknown as { code: string; times: number; last_at: Date; last_by: string | null }[];
}

/** Who has recorded objects in this stocktake, and how many each. */
export async function stocktakePeople(id: number) {
	return (await db().execute(sql`
		SELECT u.first_name || ' ' || u.last_name AS name, count(*)::int AS events, max(e.received_at) AS last_at
		FROM "stocktake_event" e JOIN "user" u ON u.id = e.user_id
		WHERE e.stocktake_id = ${id}
		GROUP BY u.id, u.first_name, u.last_name ORDER BY max(e.received_at) DESC
	`)) as unknown as { name: string; events: number; last_at: Date }[];
}

async function latestEventId(id: number): Promise<number> {
	const [{ n }] = (await db().execute(sql`SELECT coalesce(max(id), 0)::bigint AS n FROM "stocktake_event" WHERE stocktake_id = ${id}`)) as unknown as { n: string | number }[];
	return Number(n);
}

/** Every stocktake, newest first, with totals. */
export async function listStocktakes() {
	const rows = await db()
		.select({
			id: st.id,
			stocktakeNumber: st.stocktakeNumber,
			name: st.name,
			status: st.status,
			locationId: st.locationId,
			locationName: schema.location.name,
			includeSublocations: st.includeSublocations,
			startedAt: st.startedAt,
			finishedAt: sql<Date | null>`coalesce(${st.finishedAt}, ${st.cancelledAt})`,
			startedByName: sql<string | null>`${starter.firstName} || ' ' || ${starter.lastName}`,
			expected: sql<number>`coalesce(${st.expectedCount}, (SELECT count(*)::int FROM "stocktake_item" i WHERE i.stocktake_id = "stocktake"."id" AND i.expected))`,
			found: sql<number>`coalesce(${st.foundCount}, (SELECT count(*)::int FROM "stocktake_item" i WHERE i.stocktake_id = "stocktake"."id" AND i.expected AND i.found_at IS NOT NULL))`,
			missing: st.missingCount,
			misplaced: st.misplacedCount
		})
		.from(st)
		.innerJoin(schema.location, eq(schema.location.id, st.locationId))
		.leftJoin(starter, eq(starter.id, st.startedBy))
		.orderBy(desc(st.id));
	const info = await locationInfo();
	return rows.map((r) => ({ ...r, locationPath: info.labels.get(r.locationId)?.path ?? r.locationName }));
}

/** How many stocktakes are open. */
export async function openStocktakeCount(): Promise<number> {
	const [{ n }] = (await db().execute(sql`SELECT count(*)::int AS n FROM "stocktake" WHERE status = 'open'`)) as unknown as { n: number }[];
	return n;
}

// ---------------------------------------------------------------------------
// Recording: scans and ticks
// ---------------------------------------------------------------------------

export interface EventInput {
	clientId: string;
	action: StocktakeAction;
	objectId?: number | null;
	code?: string | null;
	method?: StocktakeMethod | null;
	locationId?: number | null;
	conditionId?: number | null;
	note?: string | null;
	happenedAt?: string | null;
	device?: string | null;
	/** Who made the scan on the phone. Scans are only accepted from that person's own session. */
	userId?: string | null;
}

export interface EventResult {
	clientId: string;
	/**
	 * applied, ignored, unknown and late are stored. invalid could not be read. other_person and
	 * failed are not stored: the phone keeps them and tries again (failed) or waits for the right
	 * person to sign in (other_person).
	 */
	outcome: 'applied' | 'ignored' | 'unknown' | 'late' | 'invalid' | 'other_person' | 'failed';
	objectId: number | null;
	objectNumber: string | null;
	title: string | null;
	expected: boolean | null;
	result: ItemResult | null;
	message: string;
}

/** Read one event sent by a device, refusing anything malformed. */
export function readEvent(raw: unknown): EventInput | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const clientId = typeof r.clientId === 'string' ? r.clientId.trim() : '';
	if (!/^[A-Za-z0-9-]{8,64}$/.test(clientId)) return null;
	const action = r.action === 'not_found' ? 'not_found' : r.action === 'found' ? 'found' : null;
	if (!action) return null;
	const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
	const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null);
	const objectId = int(r.objectId);
	const code = str(r.code, 500);
	if (!objectId && !code) return null;
	return {
		clientId,
		action,
		objectId,
		code,
		method: METHODS.includes(r.method as StocktakeMethod) ? (r.method as StocktakeMethod) : 'typed',
		locationId: int(r.locationId),
		conditionId: int(r.conditionId),
		note: str(r.note, 1000),
		happenedAt: str(r.happenedAt, 40),
		device: str(r.device, 100),
		userId: str(r.userId, 100)
	};
}

type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];

async function resolveObject(tx: Tx, e: EventInput) {
	const cols = { id: o.id, objectNumber: o.objectNumber, accessionNumber: o.accessionNumber, title: o.title, status: o.status, currentLocationId: o.currentLocationId, parentId: o.parentId };
	if (e.objectId) {
		const [row] = await tx.select(cols).from(o).where(eq(o.id, e.objectId));
		if (row && row.status !== 'deleted') return row;
	}
	const key = codeKey(parseScanCode(e.code ?? ''));
	if (!key) return null;
	const rows = await tx
		.select(cols)
		.from(o)
		.where(and(sql`${o.status} <> 'deleted'`, sql`(upper(${o.objectNumber}) = ${key} OR upper(${o.accessionNumber}) = ${key})`))
		.limit(5);
	return rows.find((r) => codeKey(r.objectNumber) === key) ?? rows[0] ?? null;
}

/** Parts (and parts of parts) of an object that are on this stocktake's list. */
async function partItemsOf(tx: Tx, stocktakeId: number, objectId: number) {
	return (await tx.execute(sql`
		WITH RECURSIVE parts(id) AS (
			SELECT c.id FROM "object" c WHERE c.parent_id = ${objectId} AND c.status <> 'deleted'
			UNION
			SELECT c.id FROM "object" c JOIN parts p ON c.parent_id = p.id WHERE c.status <> 'deleted'
		)
		SELECT i.id, i.object_id, i.found_at, i.method, i.last_event_at FROM "stocktake_item" i JOIN parts p ON p.id = i.object_id
		WHERE i.stocktake_id = ${stocktakeId}
		FOR UPDATE OF i
	`)) as unknown as { id: number; object_id: number; found_at: Date | null; method: string | null; last_event_at: Date | null }[];
}

/**
 * Record scans and ticks from one person, in order. Safe to call again with the same events:
 * each client id is stored once and gets the same answer.
 */
export async function recordEvents(stocktakeId: number, events: EventInput[], userId: string): Promise<EventResult[]> {
	const s = await stocktakeRow(stocktakeId);
	const { stocktake: settings } = await getSettings('stocktake');
	const info = await locationInfo();
	const scope = new Set(locationScope(s.locationId, s.includeSublocations, info.parents));
	const conditions = new Set(
		(await db().select({ id: schema.lookup.id }).from(schema.lookup).where(eq(schema.lookup.list, 'condition'))).map((x) => x.id)
	);
	const out: EventResult[] = [];

	for (const e of events) {
		const base = { clientId: e.clientId, objectId: null, objectNumber: null, title: null, expected: null, result: null } as const;
		// A scan made by someone else on a shared phone waits on the phone for them to sign in.
		if (e.userId && e.userId !== userId) {
			out.push({ ...base, outcome: 'other_person', message: 'Made by someone else on this phone. It is sent when they sign in.' });
			continue;
		}
		try {
			out.push(await recordOne(e));
		} catch (err) {
			// One scan the server cannot save must not hold up the others; the phone tries it again later.
			console.error('[stocktake] could not save a scan', e.clientId, err);
			out.push({ ...base, outcome: 'failed', message: 'The server could not save this scan. It will be tried again.' });
		}
	}
	return out;

	function recordOne(e: EventInput) {
		return db().transaction(async (tx): Promise<EventResult> => {
			const base = { clientId: e.clientId, objectId: null, objectNumber: null, title: null, expected: null, result: null } as const;
			// Already stored (a resend): answer as before.
			const [prev] = await tx.select({ outcome: se.outcome, objectId: se.objectId }).from(se).where(eq(se.clientId, e.clientId));
			if (prev) {
				const obj = prev.objectId ? (await tx.select({ n: o.objectNumber, t: o.title }).from(o).where(eq(o.id, prev.objectId)))[0] : null;
				return { ...base, outcome: prev.outcome as EventResult['outcome'], objectId: prev.objectId, objectNumber: obj?.n ?? null, title: obj?.t ?? null, message: 'Already saved.' };
			}
			// Shared lock on the stocktake: Finish and Cancel take it exclusively, so a scan either
			// lands before the totals are counted or is answered as late, never in between.
			const [cur] = await tx.select({ status: st.status }).from(st).where(eq(st.id, stocktakeId)).for('share');
			const status = cur?.status ?? s.status;
			const happenedAt = clampHappenedAt(e.happenedAt, s.startedAt);
			const obj = await resolveObject(tx, e);
			const locationId = e.locationId && scope.has(e.locationId) ? e.locationId : s.locationId;
			const conditionId = e.conditionId && conditions.has(e.conditionId) ? e.conditionId : null;
			const named = { ...base, objectId: obj?.id ?? null, objectNumber: obj?.objectNumber ?? null, title: obj?.title ?? null };

			// Decide the outcome first: the event log is insert only.
			let outcome: EventResult['outcome'] = status !== 'open' ? 'late' : !obj ? 'unknown' : 'applied';
			let item: typeof si.$inferSelect | undefined;
			if (outcome === 'applied' && obj) {
				// Locked so people recording the same object at the same moment take turns.
				[item] = await tx.select().from(si).where(and(eq(si.stocktakeId, stocktakeId), eq(si.objectId, obj.id))).for('update');
				if (!item && e.action === 'not_found') outcome = 'ignored';
				else if (item && item.lastEventId !== null && !newerWins(item.lastEventAt, happenedAt)) outcome = 'ignored';
			}
			const [ev] = await tx
				.insert(se)
				.values({
					stocktakeId,
					clientId: e.clientId,
					userId,
					action: e.action,
					objectId: obj?.id ?? null,
					code: e.code ?? obj?.objectNumber ?? null,
					method: e.method ?? null,
					locationId,
					conditionId,
					note: clean(e.note, 1000),
					happenedAt,
					outcome,
					device: e.device ?? null
				})
				.onConflictDoNothing({ target: se.clientId })
				.returning({ id: se.id });
			if (!ev) return { ...named, outcome: 'ignored', message: 'Already saved.' };
			if (outcome === 'late')
				return {
					...named,
					outcome,
					message: `Not counted: ${s.stocktakeNumber} was ${status === 'finished' ? 'finished' : 'cancelled'} before this arrived. It is listed in the report under Arrived late.`
				};
			if (!obj) return { ...named, outcome, message: `No object has the number ${parseScanCode(e.code ?? '')}. It is listed under Unknown codes.` };
			if (outcome === 'ignored') {
				return item
					? { ...named, outcome, expected: item.expected, message: `Someone recorded ${obj.objectNumber} more recently, so their record stands.` }
					: { ...named, outcome, expected: false, message: `${obj.objectNumber} was not recorded in this stocktake.` };
			}
			if (!item) {
				[item] = await tx.insert(si).values({ stocktakeId, objectId: obj.id, expected: false, expectedLocationId: obj.currentLocationId }).returning();
			}
			const now = new Date();
			if (e.action === 'found') {
				const already = !!item.foundAt;
				await tx
					.update(si)
					.set({
						foundAt: item.foundAt ?? happenedAt,
						foundBy: already ? item.foundBy : userId,
						foundLocationId: locationId,
						method: already && item.method !== 'whole' ? item.method : (e.method ?? 'typed'),
						conditionId: conditionId ?? item.conditionId,
						note: clean(e.note, 1000) ?? item.note,
						review: null,
						reviewedAt: null,
						reviewedBy: null,
						lastEventId: ev.id,
						lastEventAt: happenedAt,
						updatedAt: now
					})
					.where(eq(si.id, item.id));
				if (settings.partsWithWhole) {
					for (const p of await partItemsOf(tx, stocktakeId, obj.id)) {
						if (p.found_at) continue;
						await tx
							.update(si)
							.set({ foundAt: happenedAt, foundBy: userId, foundLocationId: locationId, method: 'whole', lastEventId: ev.id, lastEventAt: happenedAt, updatedAt: now })
							.where(eq(si.id, p.id));
					}
				}
			} else {
				await tx
					.update(si)
					.set({ foundAt: null, foundBy: null, foundLocationId: null, method: null, conditionId: null, review: null, reviewedAt: null, reviewedBy: null, lastEventId: ev.id, lastEventAt: happenedAt, updatedAt: now })
					.where(eq(si.id, item.id));
				if (settings.partsWithWhole) {
					for (const p of await partItemsOf(tx, stocktakeId, obj.id)) {
						if (p.method !== 'whole') continue;
						await tx
							.update(si)
							.set({ foundAt: null, foundBy: null, foundLocationId: null, method: null, lastEventId: ev.id, lastEventAt: happenedAt, updatedAt: now })
							.where(eq(si.id, p.id));
					}
				}
			}
			const found = e.action === 'found';
			const misplaced = found && isMisplaced(obj.currentLocationId, locationId, info.parents);
			const res = itemResult({ expected: item.expected, found, misplaced, review: null }, status as StocktakeStatus);
			const where = info.labels.get(obj.currentLocationId)?.path ?? 'another location';
			const message = !found
				? `${obj.objectNumber} is no longer marked as found.`
				: misplaced
					? `${obj.objectNumber} is recorded at ${where}. It is flagged as misplaced for review.`
					: item.expected
						? `${obj.objectNumber} found.`
						: `${obj.objectNumber} found. It was not on the list but is recorded inside this location.`;
			return { ...named, outcome: 'applied', expected: item.expected, result: res, message };
		});
	}
}

/** What a device needs to work offline: the list, the places, the condition pick list and the settings. */
export async function deviceSnapshot(id: number, me: { id: string; name: string }) {
	const rec = await getStocktake(id);
	if (!rec) throw new StocktakeRuleError('Stocktake not found.');
	const s = rec.stocktake;
	const [items, info, conditions, settings, cursor] = await Promise.all([
		stocktakeItems(id),
		locationInfo(),
		db()
			.select({ id: schema.lookup.id, label: schema.lookup.label })
			.from(schema.lookup)
			.where(and(eq(schema.lookup.list, 'condition'), eq(schema.lookup.active, true)))
			.orderBy(asc(schema.lookup.sortOrder), asc(schema.lookup.label)),
		getSetting('stocktake'),
		latestEventId(id)
	]);
	const scope = locationScope(s.locationId, s.includeSublocations, info.parents);
	return {
		stocktake: {
			id: s.id,
			number: s.stocktakeNumber,
			name: s.name,
			status: s.status as StocktakeStatus,
			locationId: s.locationId,
			locationPath: rec.locationPath
		},
		locations: scope
			.map((lid) => ({ id: lid, path: info.labels.get(lid)?.path ?? '', code: info.labels.get(lid)?.code ?? '', parentId: info.parents.get(lid) ?? null }))
			.sort((a, b) => a.path.localeCompare(b.path)),
		/** Parents of every location, so the phone can judge misplaced objects offline. */
		parents: [...info.parents.entries()],
		items: items.map(compactItem),
		conditions,
		settings: {
			partsWithWhole: settings.partsWithWhole,
			refreshSeconds: settings.refreshSeconds,
			beep: settings.beep,
			vibrate: settings.vibrate,
			phoneKeepDays: settings.phoneKeepDays,
			waitingWarnHours: settings.waitingWarnHours,
			clockWarnMinutes: settings.clockWarnMinutes
		},
		/** Who the list was fetched for: new scans are marked with this person. */
		me,
		cursor,
		fetchedAt: new Date().toISOString()
	};
}

// ---------------------------------------------------------------------------
// Phones: check ins and late scans
// ---------------------------------------------------------------------------

export interface DeviceCheckIn {
	deviceId: string;
	waiting: number;
	oldestWaitingAt: string | null;
	clockOffsetMs: number | null;
	userAgent: string | null;
}

/** Read a phone's check in, refusing anything malformed. */
export function readCheckIn(raw: unknown, userAgent: string | null): DeviceCheckIn | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const deviceId = typeof r.id === 'string' ? r.id.trim() : '';
	if (!/^[A-Za-z0-9-]{8,64}$/.test(deviceId)) return null;
	const waiting = typeof r.waiting === 'number' && Number.isInteger(r.waiting) && r.waiting >= 0 ? Math.min(r.waiting, 1_000_000) : 0;
	const oldest = typeof r.oldestWaitingAt === 'string' && !Number.isNaN(Date.parse(r.oldestWaitingAt)) ? r.oldestWaitingAt : null;
	const offset = typeof r.clockOffsetMs === 'number' && Number.isFinite(r.clockOffsetMs) ? Math.max(-2_000_000_000, Math.min(2_000_000_000, Math.round(r.clockOffsetMs))) : null;
	return { deviceId, waiting, oldestWaitingAt: waiting ? oldest : null, clockOffsetMs: offset, userAgent: userAgent?.slice(0, 300) || null };
}

/** Record that a phone checked in, with how many scans it still holds. */
export async function checkIn(stocktakeId: number, userId: string, c: DeviceCheckIn) {
	const d = schema.stocktakeDevice;
	const now = new Date();
	const values = { waiting: c.waiting, oldestWaitingAt: c.oldestWaitingAt ? new Date(c.oldestWaitingAt) : null, clockOffsetMs: c.clockOffsetMs, userAgent: c.userAgent, lastSeenAt: now };
	await db()
		.insert(d)
		.values({ stocktakeId, deviceId: c.deviceId, userId, ...values })
		.onConflictDoUpdate({ target: [d.stocktakeId, d.deviceId, d.userId], set: values });
}

/** Phones that have worked on a stocktake, newest first, with who used them and what they still hold. */
export async function stocktakeDevices(id: number) {
	const d = schema.stocktakeDevice;
	const rows = await db()
		.select({
			deviceId: d.deviceId,
			name: sql<string>`${schema.user.firstName} || ' ' || ${schema.user.lastName}`,
			waiting: d.waiting,
			oldestWaitingAt: d.oldestWaitingAt,
			clockOffsetMs: d.clockOffsetMs,
			userAgent: d.userAgent,
			lastSeenAt: d.lastSeenAt
		})
		.from(d)
		.innerJoin(schema.user, eq(schema.user.id, d.userId))
		.where(eq(d.stocktakeId, id))
		.orderBy(desc(d.lastSeenAt));
	return rows.map((r) => ({ ...r, phone: phoneName(r.userAgent) }));
}

/** A short, friendly name for a browser's user agent: iPhone, Android phone, and so on. */
export function phoneName(ua: string | null): string {
	if (!ua) return 'Device';
	if (/iPhone/i.test(ua)) return 'iPhone';
	if (/iPad/i.test(ua)) return 'iPad';
	if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Android phone' : 'Android tablet';
	if (/Macintosh/i.test(ua)) return 'Mac';
	if (/Windows/i.test(ua)) return 'Windows computer';
	if (/Linux|CrOS/i.test(ua)) return 'Computer';
	return 'Device';
}

/**
 * Scans that arrived after the stocktake finished or was cancelled. They are kept in the log but
 * not counted; staff can look at them in the report and mark an object found if it was really there.
 */
export async function lateScans(id: number) {
	const loc = schema.location;
	return db()
		.select({
			id: se.id,
			action: se.action,
			code: se.code,
			objectId: se.objectId,
			objectNumber: o.objectNumber,
			title: o.title,
			missingHere: sql<boolean>`coalesce(${o.missingStocktakeId} = ${id} AND ${o.missingAt} IS NOT NULL, false)`,
			locationId: se.locationId,
			locationName: loc.name,
			happenedAt: se.happenedAt,
			receivedAt: se.receivedAt,
			name: sql<string | null>`${schema.user.firstName} || ' ' || ${schema.user.lastName}`
		})
		.from(se)
		.leftJoin(o, eq(o.id, se.objectId))
		.leftJoin(loc, eq(loc.id, se.locationId))
		.leftJoin(schema.user, eq(schema.user.id, se.userId))
		.where(and(eq(se.stocktakeId, id), eq(se.outcome, 'late')))
		.orderBy(desc(se.happenedAt))
		.limit(1000);
}

/** The short form of a stocktake item sent to phones for offline use. */
export function compactItem(i: ItemRow) {
	return {
		id: i.objectId,
		n: i.objectNumber,
		a: i.accessionNumber,
		t: i.title,
		p: i.parentId,
		e: i.expected,
		l: i.currentLocationId,
		f: !!i.foundAt,
		fl: i.foundLocationId,
		c: i.conditionId,
		note: i.note,
		by: i.foundByName,
		m: i.method,
		r: i.result
	};
}
export type CompactItem = ReturnType<typeof compactItem>;

/** Changes since a device's last fetch: items touched by newer events, and the new cursor. */
export async function changesSince(id: number, since: number) {
	const s = await stocktakeRow(id);
	const [items, cursor] = await Promise.all([stocktakeItems(id, { since }), latestEventId(id)]);
	return { status: s.status as StocktakeStatus, items: items.map(compactItem), cursor };
}

// ---------------------------------------------------------------------------
// Finish and cancel
// ---------------------------------------------------------------------------

/**
 * Lock a stocktake for Finish or Cancel. Scans take a shared lock on the same row while they are
 * saved, so this waits for scans already arriving, and scans that arrive after it are late.
 */
async function lockOpen(tx: Tx, id: number, message: string) {
	const [row] = await tx.select().from(st).where(eq(st.id, id)).for('update');
	if (!row) throw new StocktakeRuleError('Stocktake not found.');
	if (row.status !== 'open') throw new StocktakeRuleError(message);
	return row;
}

/** Finish a stocktake (locked so it cannot race a phone sync): mark missing objects and close it. */
export async function finishStocktake(id: number, userId: string) {
	return db().transaction((tx) => finishLocked(tx, id, userId));
}

async function finishLocked(tx: Tx, id: number, userId: string) {
	const s = await lockOpen(tx, id, 'This stocktake is already finished or cancelled.');
	const { stocktake: settings, regional } = await getSettings('stocktake', 'regional');
	const items = await stocktakeItems(id);
	const unknown = (await unknownCodes(id)).length;
	const now = new Date();
	const reason = `Stocktake ${s.stocktakeNumber}`;
	let missing = 0;
	let foundAgain = 0;
	let conditions = 0;
	const { onLoanLocationId } = await getSetting('loans');
	for (const i of items) {
		const live = (LIVE_STATUSES as readonly string[]).includes(i.status);
		if (!live) continue;
		if (i.expected && !i.foundAt) {
			// Left the location properly since the stocktake started (moved, or out on loan): not missing.
			if (i.currentLocationId === onLoanLocationId) continue;
			if (!settings.markMissing) continue;
			if (!i.missingAt) {
				await tx.update(o).set({ missingAt: now, missingStocktakeId: id, updatedBy: userId }).where(eq(o.id, i.objectId));
				await tx.insert(schema.procedureEvent).values({ objectId: i.objectId, type: 'missing', userId, notes: `Not found in ${reason}.`, details: { stocktakeId: id, stocktakeNumber: s.stocktakeNumber } });
				await audit({ userId, table: 'object', recordId: i.objectId, action: 'missing', changes: { missing: { before: false, after: true } }, note: reason }, tx);
			}
			missing++;
		}
		if (i.foundAt) {
			if (i.missingAt) {
				await tx.update(o).set({ missingAt: null, missingStocktakeId: null, updatedBy: userId }).where(eq(o.id, i.objectId));
				await tx.insert(schema.procedureEvent).values({ objectId: i.objectId, type: 'found', userId, notes: `Found in ${reason}.`, details: { stocktakeId: id, stocktakeNumber: s.stocktakeNumber } });
				await audit({ userId, table: 'object', recordId: i.objectId, action: 'found', changes: { missing: { before: true, after: false } }, note: reason }, tx);
				foundAgain++;
			}
			if (settings.updateCondition) {
				// The condition picked and the note written while scanning become the object's
				// condition, condition note and condition date.
				const [cur] = await tx.select({ conditionId: o.conditionId, conditionNote: o.conditionNote, conditionDate: o.conditionDate }).from(o).where(eq(o.id, i.objectId));
				const changed = cur ? conditionChanges(cur, { conditionId: i.conditionId, note: i.note }, dayIn(i.foundAt, regional.timeZone)) : null;
				if (cur && changed) {
					await tx.update(o).set({ ...changed, updatedBy: userId }).where(eq(o.id, i.objectId));
					const changes: Record<string, { before: unknown; after: unknown }> = {};
					for (const [k, v] of Object.entries(changed)) changes[k] = { before: cur[k as keyof typeof cur], after: v };
					await audit({ userId, table: 'object', recordId: i.objectId, action: 'update', changes, note: reason }, tx);
					conditions++;
				}
			}
		}
	}
	const t = totalsOf(items, unknown);
	await tx
		.update(st)
		.set({
			status: 'finished',
			finishedAt: now,
			finishedBy: userId,
			expectedCount: t.expected,
			foundCount: t.found,
			missingCount: t.pending,
			misplacedCount: t.misplaced,
			unknownCount: unknown,
			updatedBy: userId
		})
		.where(eq(st.id, id));
	await audit({
		userId,
		table: 'stocktake',
		recordId: id,
		action: 'status',
		changes: { status: { before: 'open', after: 'finished' } },
		note: `${t.found} of ${t.expected} found, ${t.pending} missing, ${t.misplaced} misplaced`
	}, tx);
	return { ...t, missingMarked: missing, foundAgain, conditions };
}

/** Cancel a stocktake in progress. */
export async function cancelStocktake(id: number, note: string | null, userId: string) {
	await db().transaction(async (tx) => {
		await lockOpen(tx, id, 'Only a stocktake in progress can be cancelled.');
		await tx.update(st).set({ status: 'cancelled', cancelledAt: new Date(), cancelledBy: userId, updatedBy: userId }).where(eq(st.id, id));
		await audit({ userId, table: 'stocktake', recordId: id, action: 'status', changes: { status: { before: 'open', after: 'cancelled' } }, note: clean(note, 1000) }, tx);
	});
}

/** Change a stocktake's name and notes. Cancelled stocktakes are read only. */
export async function updateStocktakeDetails(id: number, input: { name: string | null; notes: string | null }, userId: string) {
	const s = await stocktakeRow(id);
	if (s.status === 'cancelled') throw new StocktakeRuleError('A cancelled stocktake is read only.');
	const next = { name: clean(input.name, 200), notes: clean(input.notes, 5000) };
	if (next.name === s.name && next.notes === s.notes) return false;
	await db().update(st).set({ ...next, updatedBy: userId }).where(eq(st.id, id));
	await audit({ userId, table: 'stocktake', recordId: id, action: 'update', changes: { name: { before: s.name, after: next.name }, notes: { before: s.notes, after: next.notes } } });
	return true;
}

// ---------------------------------------------------------------------------
// Misplaced review
// ---------------------------------------------------------------------------

/**
 * Misplaced objects: move them to where they were found (normal movement history, with the
 * stocktake number as the reason), or leave them as recorded. Works during and after the stocktake.
 */
export async function reviewMisplaced(id: number, objectIds: number[], decision: StocktakeReview, userId: string) {
	const s = await stocktakeRow(id);
	if (s.status === 'cancelled') throw new StocktakeRuleError('A cancelled stocktake is read only.');
	if (!objectIds.length) throw new StocktakeRuleError('Select at least one misplaced object.');
	const items = (await stocktakeItems(id)).filter((i) => objectIds.includes(i.objectId) && i.misplaced);
	if (!items.length) throw new StocktakeRuleError('None of the selected objects is waiting for review.');
	const { onLoanLocationId } = await getSetting('loans');
	const now = new Date();
	let n = 0;
	for (const i of items) {
		if (decision === 'moved') {
			if (!i.foundLocationId || !(LIVE_STATUSES as readonly string[]).includes(i.status) || i.currentLocationId === onLoanLocationId) continue;
			const [loc] = await db().select({ active: schema.location.active }).from(schema.location).where(eq(schema.location.id, i.foundLocationId));
			if (!loc?.active) continue;
			const reason = `Found in stocktake ${s.stocktakeNumber}`;
			await db().transaction(async (tx) => {
				await tx.update(o).set({ currentLocationId: i.foundLocationId!, updatedBy: userId }).where(eq(o.id, i.objectId));
				await tx.insert(schema.movement).values({ objectId: i.objectId, fromLocationId: i.currentLocationId, toLocationId: i.foundLocationId!, movedBy: userId, reason });
				await tx.update(si).set({ review: 'moved', reviewedAt: now, reviewedBy: userId, updatedAt: now }).where(eq(si.id, i.itemId));
			});
			await audit({ userId, table: 'object', recordId: i.objectId, action: 'move', changes: { currentLocationId: { before: i.currentLocationId, after: i.foundLocationId } }, note: reason });
		} else {
			await db().update(si).set({ review: 'left', reviewedAt: now, reviewedBy: userId, updatedAt: now }).where(eq(si.id, i.itemId));
		}
		n++;
	}
	await audit({ userId, table: 'stocktake', recordId: id, action: decision === 'moved' ? 'update-locations' : 'leave-as-recorded', changes: { objects: { before: null, after: items.map((i) => i.objectId) } } });
	return n;
}

// ---------------------------------------------------------------------------
// The object record
// ---------------------------------------------------------------------------

/** Missing details and the last stocktake that found the object, for its record. */
export async function stocktakeInfoFor(objectId: number) {
	const [obj] = await db()
		.select({ missingAt: o.missingAt, stocktakeId: o.missingStocktakeId, number: st.stocktakeNumber })
		.from(o)
		.leftJoin(st, eq(st.id, o.missingStocktakeId))
		.where(eq(o.id, objectId));
	const [last] = await db()
		.select({ id: st.id, number: st.stocktakeNumber, foundAt: si.foundAt })
		.from(si)
		.innerJoin(st, eq(st.id, si.stocktakeId))
		.where(and(eq(si.objectId, objectId), isNotNull(si.foundAt), eq(st.status, 'finished')))
		.orderBy(desc(si.foundAt))
		.limit(1);
	return {
		missing: obj?.missingAt ? { at: obj.missingAt, stocktakeId: obj.stocktakeId, number: obj.number } : null,
		lastChecked: last ? { stocktakeId: last.id, number: last.number, at: last.foundAt! } : null
	};
}

/** Mark as found on the object record: clears Missing, and can move the object to where it is now. */
export async function markFound(objectId: number, locationId: number | null, note: string | null, userId: string) {
	const [obj] = await db().select({ missingAt: o.missingAt, loc: o.currentLocationId, status: o.status }).from(o).where(eq(o.id, objectId));
	if (!obj) throw new StocktakeRuleError('Object not found.');
	if (!obj.missingAt) throw new StocktakeRuleError('This object is not marked Missing.');
	const reason = clean(note, 500) ?? 'Found after being marked Missing';
	if (locationId && locationId !== obj.loc) {
		const [loc] = await db().select({ active: schema.location.active }).from(schema.location).where(eq(schema.location.id, locationId));
		if (!loc?.active) throw new StocktakeRuleError('Choose an active location.');
		const { onLoanLocationId } = await getSetting('loans');
		if (locationId === onLoanLocationId) throw new StocktakeRuleError('Only loans move objects to On loan.');
		await db().update(o).set({ currentLocationId: locationId, updatedBy: userId }).where(eq(o.id, objectId));
		await db().insert(schema.movement).values({ objectId, fromLocationId: obj.loc, toLocationId: locationId, movedBy: userId, reason });
		await audit({ userId, table: 'object', recordId: objectId, action: 'move', changes: { currentLocationId: { before: obj.loc, after: locationId } }, note: reason });
	}
	await db().update(o).set({ missingAt: null, missingStocktakeId: null, updatedBy: userId }).where(eq(o.id, objectId));
	await db().insert(schema.procedureEvent).values({ objectId, type: 'found', userId, notes: reason });
	await audit({ userId, table: 'object', recordId: objectId, action: 'found', changes: { missing: { before: true, after: false } }, note: reason });
}

/** Objects marked Missing, for the dashboard of the stocktake page. */
export async function missingCount(): Promise<number> {
	const [{ n }] = (await db().execute(sql`SELECT count(*)::int AS n FROM "object" WHERE missing_at IS NOT NULL AND status IN ('received', 'under_review', 'accessioned')`)) as unknown as { n: number }[];
	return n;
}

