/**
 * Stocktake rules shared by the server and the phone scan page (which runs offline),
 * so both read labels and judge results the same way.
 */

export type StocktakeStatus = 'open' | 'finished' | 'cancelled';
export type StocktakeMethod = 'scan' | 'photo' | 'typed' | 'tick' | 'whole';
export type StocktakeAction = 'found' | 'not_found';
export type StocktakeReview = 'moved' | 'left';

/** found: in its recorded place. misplaced: found somewhere else. pending: not found yet. missing: not found by the end. */
export type ItemResult = 'found' | 'misplaced' | 'pending' | 'missing';

export const STOCKTAKE_STATUS_LABELS: Record<StocktakeStatus, string> = {
	open: 'In progress',
	finished: 'Finished',
	cancelled: 'Cancelled'
};

export const METHOD_LABELS: Record<StocktakeMethod, string> = {
	scan: 'Camera scan',
	photo: 'Photo of label',
	typed: 'Typed or scanner',
	tick: 'Ticked on list',
	whole: 'With its whole'
};

export const RESULT_LABELS: Record<ItemResult, string> = {
	found: 'Found',
	misplaced: 'Misplaced',
	pending: 'Not found yet',
	missing: 'Missing'
};

/**
 * What a scanned or typed code says. Labels carry the object number as a Code 128 barcode,
 * and a QR code with the object's website address (.../objects/OBJ-000123/). People may also
 * type the object number or the accession number.
 */
export function parseScanCode(raw: string): string {
	let v = raw.trim();
	if (!v) return '';
	const m = v.match(/\/objects\/([^/?#]+)/i);
	if (m) {
		try {
			v = decodeURIComponent(m[1]);
		} catch {
			v = m[1];
		}
	}
	return v.trim().slice(0, 100);
}

/** Normalise for matching: object and accession numbers match ignoring case and outer spaces. */
export function codeKey(v: string | null | undefined): string {
	return (v ?? '').trim().toUpperCase();
}

export interface CodeTarget {
	id: number;
	objectNumber: string;
	accessionNumber: string | null;
}

/** Find the object a code points at: object number first, then accession number. */
export function matchCode<T extends CodeTarget>(raw: string, objects: Iterable<T>): T | null {
	const key = codeKey(parseScanCode(raw));
	if (!key) return null;
	let byAccession: T | null = null;
	for (const o of objects) {
		if (codeKey(o.objectNumber) === key) return o;
		if (!byAccession && o.accessionNumber && codeKey(o.accessionNumber) === key) byAccession = o;
	}
	return byAccession;
}

/** True when location `id` is `rootId` or inside it. `parents` maps each location to its parent. */
export function isWithin(id: number | null | undefined, rootId: number | null | undefined, parents: Map<number, number | null>): boolean {
	if (id == null || rootId == null) return false;
	let cur: number | null | undefined = id;
	const seen = new Set<number>();
	while (cur != null && !seen.has(cur)) {
		if (cur === rootId) return true;
		seen.add(cur);
		cur = parents.get(cur) ?? null;
	}
	return false;
}

/** The location and every location inside it. */
export function locationScope(rootId: number, includeSublocations: boolean, parents: Map<number, number | null>): number[] {
	if (!includeSublocations) return [rootId];
	return [...parents.keys(), rootId].filter((id, i, all) => all.indexOf(id) === i && isWithin(id, rootId, parents));
}

/**
 * An object found somewhere is misplaced when its recorded location is not where it was
 * found and not a place inside it (found in the store room, recorded on a shelf in it, is fine).
 */
export function isMisplaced(recordedLocationId: number | null, foundLocationId: number | null, parents: Map<number, number | null>): boolean {
	if (foundLocationId == null) return false;
	return !isWithin(recordedLocationId, foundLocationId, parents);
}

export interface ResultInput {
	expected: boolean;
	found: boolean;
	misplaced: boolean;
	review: StocktakeReview | null;
}

/** The result shown for one object in a stocktake, or null when it no longer belongs on any list. */
export function itemResult(i: ResultInput, status: StocktakeStatus): ItemResult | null {
	if (i.found) return i.misplaced || i.review ? 'misplaced' : 'found';
	if (!i.expected) return null;
	return status === 'finished' ? 'missing' : 'pending';
}

/** Whole percent, never 100 until everything is found. */
export function progressPercent(found: number, expected: number): number {
	if (expected <= 0) return 0;
	const p = Math.floor((found / expected) * 100);
	return found < expected ? Math.min(p, 99) : 100;
}

/**
 * Which of two actions on the same object wins: the one that happened later on its device.
 * Ties keep the one already applied, so a resend never flips the result.
 */
export function newerWins(appliedAt: Date | string | null, incomingAt: Date | string): boolean {
	if (!appliedAt) return true;
	return new Date(incomingAt).getTime() > new Date(appliedAt).getTime();
}

/** Keep a device's clock honest: never in the future, never before the stocktake started. */
export function clampHappenedAt(deviceTime: string | Date | null | undefined, startedAt: Date, now = new Date()): Date {
	const t = deviceTime ? new Date(deviceTime) : now;
	if (Number.isNaN(t.getTime()) || t > now) return now;
	if (t < startedAt) return startedAt;
	return t;
}

// ---------------------------------------------------------------------------
// Phones working offline
// ---------------------------------------------------------------------------

/**
 * How far the phone's clock is from the server's, in milliseconds (positive: the phone is ahead).
 * Uses the middle of the request, so the time the answer took to travel mostly cancels out.
 */
export function clockOffsetMs(sentAt: number, receivedAt: number, serverTime: string | number | Date): number | null {
	const server = new Date(serverTime).getTime();
	if (!Number.isFinite(server) || !Number.isFinite(sentAt) || !Number.isFinite(receivedAt) || receivedAt < sentAt) return null;
	return Math.round((sentAt + receivedAt) / 2 - server);
}

/** The phone's time corrected by its known clock offset, as an ISO string. */
export function correctedNow(offsetMs: number | null | undefined, now = Date.now()): string {
	return new Date(now - (offsetMs ?? 0)).toISOString();
}

/** True when the clock offset is more than the warning limit (minutes; 0 turns the warning off). */
export function clockIsOff(offsetMs: number | null | undefined, warnMinutes: number): boolean {
	return warnMinutes > 0 && offsetMs != null && Math.abs(offsetMs) > warnMinutes * 60_000;
}

/** True when the oldest waiting scan is older than the warning limit (hours; 0 turns it off). */
export function waitedTooLong(oldestWaitingAt: string | null | undefined, warnHours: number, now = Date.now()): boolean {
	if (!oldestWaitingAt || warnHours <= 0) return false;
	const t = new Date(oldestWaitingAt).getTime();
	return Number.isFinite(t) && now - t > warnHours * 3_600_000;
}

export interface KeptStocktake {
	id: number;
	status: StocktakeStatus;
	/** When the phone last heard from the server about it. */
	fetchedAt: string;
	/** Scans for it that have not been sent. */
	waiting: number;
}

/**
 * Stocktakes a phone can forget: closed for longer than keepDays (judged by when the phone last
 * heard about them), with no scans still waiting. 0 keeps everything.
 */
export function stocktakesToForget(kept: KeptStocktake[], keepDays: number, now = Date.now()): number[] {
	if (keepDays <= 0) return [];
	return kept
		.filter((k) => k.status !== 'open' && k.waiting === 0 && now - new Date(k.fetchedAt).getTime() > keepDays * 86_400_000)
		.map((k) => k.id);
}

// ---------------------------------------------------------------------------
// Condition recorded during a stocktake
// ---------------------------------------------------------------------------

export interface ObjectCondition {
	conditionId: number | null;
	conditionNote: string | null;
	conditionDate: string | null;
}

/**
 * What a stocktake's condition check changes on the object when it finishes: the condition picked
 * (if any), the note written (if any) as the condition note, and the condition date (the day it
 * was found). A note alone still updates the note and date; nothing picked and nothing written
 * changes nothing. An existing condition note is kept when only a condition was picked.
 * Returns only the fields that change, or null.
 */
export function conditionChanges(cur: ObjectCondition, found: { conditionId: number | null; note: string | null }, day: string): Partial<ObjectCondition> | null {
	const note = found.note?.trim() || null;
	if (!found.conditionId && !note) return null;
	const next: ObjectCondition = { conditionId: found.conditionId ?? cur.conditionId, conditionNote: note ?? cur.conditionNote, conditionDate: day };
	const out: Partial<ObjectCondition> = {};
	for (const k of ['conditionId', 'conditionNote', 'conditionDate'] as const) if (next[k] !== cur[k]) (out as Record<string, unknown>)[k] = next[k];
	return Object.keys(out).length ? out : null;
}
