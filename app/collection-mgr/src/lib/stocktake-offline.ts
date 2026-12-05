/**
 * The phone's own storage for the stocktake scan page (IndexedDB), so scanning keeps working
 * without a connection. It holds each stocktake's list as last fetched (one row per object, so a
 * change rewrites only that object), a queue of scans waiting to be sent, and this phone's code.
 * Each scan has a code made on the phone, so sending it twice is harmless.
 *
 * Used by the scan page and by the service worker (which sends waiting scans in the background
 * where the browser allows it), so it must not touch window or localStorage.
 */
import { clockOffsetMs as offsetFrom, type StocktakeAction, type StocktakeMethod, type StocktakeStatus } from './stocktake';

export interface QueuedEvent {
	clientId: string;
	stocktakeId: number;
	action: StocktakeAction;
	objectId: number | null;
	code: string | null;
	method: StocktakeMethod;
	locationId: number | null;
	conditionId: number | null;
	note: string | null;
	happenedAt: string;
	/** Who made the scan. Only sent while that person is signed in. Missing on scans kept before this was added. */
	userId?: string | null;
	userName?: string | null;
	/** Filled in once the server has answered. */
	sent: boolean;
	outcome?: string;
	message?: string;
	/** For the recent scans list. */
	label: string;
}

/** The parts of a kept stocktake other than its objects. */
export interface SnapshotMeta {
	stocktake: { id: number; status: StocktakeStatus };
	fetchedAt: string;
	[key: string]: unknown;
}

const DB_NAME = 'cml-stocktake';
const VERSION = 2;

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, VERSION);
		req.onupgradeneeded = (ev) => {
			const db = req.result;
			const tx = req.transaction!;
			if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
			if (!db.objectStoreNames.contains('events')) {
				const s = db.createObjectStore('events', { keyPath: 'clientId' });
				s.createIndex('stocktake', 'stocktakeId');
			}
			if (!db.objectStoreNames.contains('items')) {
				const s = db.createObjectStore('items', { keyPath: ['s', 'id'] });
				s.createIndex('stocktake', 's');
			}
			if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
			// Version 1 kept each list as one record: move its objects into their own rows.
			if (ev.oldVersion === 1) {
				const snaps = tx.objectStore('snapshots');
				const items = tx.objectStore('items');
				snaps.openCursor().onsuccess = (e) => {
					const cur = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
					if (!cur) return;
					const row = cur.value as { id: number; snap: { items?: { id: number }[] } & Record<string, unknown> };
					const list = row.snap.items ?? [];
					for (const it of list) items.put({ ...it, s: row.id });
					delete row.snap.items;
					cur.update(row);
					cur.continue();
				};
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
		req.onblocked = () => reject(new Error('blocked'));
	});
}

let dbPromise: Promise<IDBDatabase> | null = null;
function db() {
	dbPromise ??= open().catch((e) => {
		dbPromise = null;
		throw e;
	});
	return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

function finished(tx: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error ?? new Error('aborted'));
	});
}

type StoreName = 'snapshots' | 'events' | 'items' | 'meta';

async function store(name: StoreName, mode: IDBTransactionMode) {
	return (await db()).transaction(name, mode).objectStore(name);
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

/** Keep a whole list as fetched: its details and every object, replacing what was kept before. */
export async function saveSnapshot<T extends SnapshotMeta & { items: { id: number }[] }>(snap: T) {
	const { items, ...meta } = snap;
	const tx = (await db()).transaction(['snapshots', 'items'], 'readwrite');
	tx.objectStore('snapshots').put({ id: snap.stocktake.id, snap: meta });
	const store = tx.objectStore('items');
	const keys = await done(store.index('stocktake').getAllKeys(snap.stocktake.id));
	const fresh = new Set(items.map((i) => i.id));
	for (const k of keys) if (!fresh.has((k as [number, number])[1])) store.delete(k);
	for (const it of items) store.put({ ...it, s: snap.stocktake.id });
	await finished(tx);
}

/** Keep a list's details (status, cursor, time fetched) without rewriting its objects. */
export async function saveSnapshotMeta(meta: SnapshotMeta) {
	const { items: _items, ...rest } = meta as SnapshotMeta & { items?: unknown };
	await done((await store('snapshots', 'readwrite')).put({ id: meta.stocktake.id, snap: rest }));
}

/** Keep only the objects that changed. */
export async function putItems(stocktakeId: number, items: { id: number }[]) {
	if (!items.length) return;
	const tx = (await db()).transaction('items', 'readwrite');
	const s = tx.objectStore('items');
	for (const it of items) s.put({ ...it, s: stocktakeId });
	await finished(tx);
}

/** The stocktake snapshot kept on the phone, with its items, or null when it was never saved. */
export async function loadSnapshot<T>(id: number): Promise<T | null> {
	const row = (await done((await store('snapshots', 'readonly')).get(id))) as { snap: Record<string, unknown> } | undefined;
	if (!row) return null;
	const items = ((await done((await store('items', 'readonly')).index('stocktake').getAll(id))) as ({ s?: number } & Record<string, unknown>)[]).map(({ s: _s, ...it }) => it);
	return { ...row.snap, items } as T;
}

// ---------------------------------------------------------------------------
// Scans
// ---------------------------------------------------------------------------

/** Save one queued scan or tick to the phone's outbox. */
export async function putEvent(e: QueuedEvent) {
	await done((await store('events', 'readwrite')).put(e));
}

/** Every scan kept for a stocktake, newest first. */
export async function eventsFor(stocktakeId: number): Promise<QueuedEvent[]> {
	const s = await store('events', 'readonly');
	const rows = (await done(s.index('stocktake').getAll(stocktakeId))) as QueuedEvent[];
	return rows.sort((a, b) => b.happenedAt.localeCompare(a.happenedAt));
}

/** Scans one person can send: their own, and any kept before scans recorded who made them. */
export function sendableBy(e: QueuedEvent, userId: string | null | undefined): boolean {
	return !e.sent && (!e.userId || !userId || e.userId === userId);
}

/** A code made on the phone for each scan. */
export function newClientId(): string {
	const c = globalThis.crypto as Crypto & { randomUUID?: () => string };
	// randomUUID needs a secure context; fall back to random numbers on plain HTTP.
	if (typeof c.randomUUID === 'function') return c.randomUUID();
	const b = new Uint8Array(16);
	c.getRandomValues(b);
	return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

// ---------------------------------------------------------------------------
// This phone
// ---------------------------------------------------------------------------

/** This phone's own code, made once and kept, so the stocktake page can tell phones apart. */
export async function deviceId(): Promise<string> {
	const s = await store('meta', 'readonly');
	const row = (await done(s.get('device'))) as { value: string } | undefined;
	if (row) return row.value;
	const value = newClientId();
	await done((await store('meta', 'readwrite')).put({ key: 'device', value }));
	return value;
}

/** A value from the phone's small key and value store, or null. */
export async function getMeta<T>(key: string): Promise<T | null> {
	const row = (await done((await store('meta', 'readonly')).get(key))) as { value: T } | undefined;
	return row?.value ?? null;
}

/** Save a value in the phone's small key and value store. */
export async function setMeta(key: string, value: unknown) {
	await done((await store('meta', 'readwrite')).put({ key, value }));
}

/** True while the phone's storage can be used (private browsing can refuse it). */
export async function storageWorks(): Promise<boolean> {
	try {
		await db();
		return true;
	} catch {
		return false;
	}
}

/**
 * Ask the browser not to clear this site's storage when space runs low or the site has not been
 * visited for a while (Safari clears it after 7 days otherwise). Returns true when it is kept.
 */
export async function keepStorage(): Promise<boolean> {
	const s = (globalThis.navigator as Navigator | undefined)?.storage;
	if (!s?.persist) return false;
	try {
		return (await s.persisted?.()) || (await s.persist());
	} catch {
		return false;
	}
}

/** Every stocktake kept on the phone, with when the phone last heard about it and how many scans wait. */
export async function keptStocktakes(): Promise<{ id: number; status: StocktakeStatus; fetchedAt: string; waiting: number }[]> {
	const snaps = (await done((await store('snapshots', 'readonly')).getAll())) as { id: number; snap: SnapshotMeta }[];
	const events = (await done((await store('events', 'readonly')).getAll())) as QueuedEvent[];
	const waiting = new Map<number, number>();
	for (const e of events) if (!e.sent) waiting.set(e.stocktakeId, (waiting.get(e.stocktakeId) ?? 0) + 1);
	return snaps.map((r) => ({ id: r.id, status: r.snap.stocktake.status, fetchedAt: r.snap.fetchedAt, waiting: waiting.get(r.id) ?? 0 }));
}

/** Number and place of each stocktake kept on the phone, for the offline notice. */
export async function keptStocktakeLabels(): Promise<Map<number, string>> {
	const snaps = (await done((await store('snapshots', 'readonly')).getAll())) as { id: number; snap: { stocktake: { number?: string; locationPath?: string } } }[];
	return new Map(snaps.map((r) => [r.id, [r.snap.stocktake.number, r.snap.stocktake.locationPath].filter(Boolean).join(', ')]));
}

/** Remove a stocktake from the phone: its list, its objects and its scans. */
export async function forgetStocktake(id: number) {
	const tx = (await db()).transaction(['snapshots', 'items', 'events'], 'readwrite');
	tx.objectStore('snapshots').delete(id);
	const items = tx.objectStore('items');
	for (const k of await done(items.index('stocktake').getAllKeys(id))) items.delete(k);
	const events = tx.objectStore('events');
	for (const k of await done(events.index('stocktake').getAllKeys(id))) events.delete(k);
	await finished(tx);
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

export interface SendResult {
	clientId: string;
	outcome: string;
	message: string;
	objectId: number | null;
	objectNumber: string | null;
	title: string | null;
	result: string | null;
}

/** ok, or why the server could not be used: no connection, signed out, or a problem on the server. */
export type Reach = { kind: 'ok' } | { kind: 'offline' } | { kind: 'signin' } | { kind: 'problem'; message: string };

export interface SendOutcome {
	reach: Reach;
	results: SendResult[];
	/** Phone clock minus server clock, from the last answer. */
	clockOffsetMs: number | null;
}

/** Fetch JSON from the app, telling a lost connection apart from a sign in page or a server problem. */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<{ reach: Reach; data?: T; sentAt: number; receivedAt: number }> {
	const sentAt = Date.now();
	let res: Response;
	try {
		res = await fetch(url, {
			...init,
			credentials: 'same-origin',
			headers: { accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) }
		});
	} catch {
		return { reach: { kind: 'offline' }, sentAt, receivedAt: Date.now() };
	}
	const receivedAt = Date.now();
	const type = res.headers.get('content-type') ?? '';
	if (res.status === 401 || res.redirected || (res.ok && !type.includes('json'))) return { reach: { kind: 'signin' }, sentAt, receivedAt };
	if (!res.ok) {
		let message = '';
		if (type.includes('json')) message = ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? '';
		if (res.status === 404) return { reach: { kind: 'problem', message: message || 'This stocktake was not found on the server.' }, sentAt, receivedAt };
		// A gateway with no app behind it (the server restarting) is the same as no connection for now.
		if (res.status === 502 || res.status === 503 || res.status === 504) return { reach: { kind: 'offline' }, sentAt, receivedAt };
		return { reach: { kind: 'problem', message: `The server could not save scans (error ${res.status}${message ? `: ${message}` : ''}).` }, sentAt, receivedAt };
	}
	try {
		return { reach: { kind: 'ok' }, data: (await res.json()) as T, sentAt, receivedAt };
	} catch {
		return { reach: { kind: 'problem', message: 'The server sent an answer the phone could not read.' }, sentAt, receivedAt };
	}
}

/** Outcomes the phone keeps trying (failed) or keeps for someone else (other_person). */
export const KEEP_OUTCOMES = new Set(['failed', 'other_person']);

/**
 * Send one person's waiting scans for a stocktake, oldest first, in batches, then check in with
 * how many are left. Each answered scan is passed to save. Stops at the first batch the server
 * cannot take, leaving the rest waiting.
 */
export async function sendWaiting(
	stocktakeId: number,
	pending: QueuedEvent[],
	opts: { device: string | null; others?: number; save: (e: QueuedEvent) => Promise<void> | void }
): Promise<SendOutcome> {
	const queue = [...pending].sort((a, b) => a.happenedAt.localeCompare(b.happenedAt));
	const results: SendResult[] = [];
	let clockOffsetMs: number | null = null;
	let i = 0;
	do {
		const batch = queue.slice(i, i + 100);
		const rest = queue.slice(i + batch.length);
		const body = JSON.stringify({
			events: batch.map((e) => ({
				clientId: e.clientId,
				action: e.action,
				objectId: e.objectId,
				code: e.code,
				method: e.method,
				locationId: e.locationId,
				conditionId: e.conditionId,
				note: e.note,
				happenedAt: e.happenedAt,
				userId: e.userId ?? null,
				device: opts.device
			})),
			device: opts.device ? { id: opts.device, waiting: rest.length + (opts.others ?? 0), oldestWaitingAt: rest[0]?.happenedAt ?? null, clockOffsetMs: await getMeta<number>('clockOffsetMs').catch(() => null) } : undefined
		});
		const r = await fetchJson<{ results: SendResult[]; serverTime?: string }>(`/admin/stocktake/${stocktakeId}/sync`, { method: 'POST', body });
		if (r.reach.kind !== 'ok' || !r.data) return { reach: r.reach, results, clockOffsetMs };
		if (r.data.serverTime) clockOffsetMs = offsetFrom(r.sentAt, r.receivedAt, r.data.serverTime);
		for (const res of r.data.results) {
			const ev = batch.find((e) => e.clientId === res.clientId);
			if (!ev) continue;
			ev.sent = !KEEP_OUTCOMES.has(res.outcome);
			ev.outcome = res.outcome;
			ev.message = res.message;
			await opts.save(ev);
			results.push(res);
		}
		i += batch.length;
	} while (i < queue.length);
	const failed = results.find((r) => r.outcome === 'failed');
	return { reach: failed ? { kind: 'problem', message: failed.message } : { kind: 'ok' }, results, clockOffsetMs };
}
