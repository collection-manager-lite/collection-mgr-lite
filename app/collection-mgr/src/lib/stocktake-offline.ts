/**
 * The phone's own storage for the stocktake scan page (IndexedDB), so scanning keeps working
 * without a connection. It holds each stocktake's list as last fetched and a queue of scans
 * waiting to be sent. Each scan has a code made on the phone, so sending it twice is harmless.
 */
import type { StocktakeAction, StocktakeMethod } from './stocktake';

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
	/** Filled in once the server has answered. */
	sent: boolean;
	outcome?: string;
	message?: string;
	/** For the recent scans list. */
	label: string;
}

const DB_NAME = 'cml-stocktake';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
			if (!db.objectStoreNames.contains('events')) {
				const s = db.createObjectStore('events', { keyPath: 'clientId' });
				s.createIndex('stocktake', 'stocktakeId');
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

let dbPromise: Promise<IDBDatabase> | null = null;
function db() {
	dbPromise ??= open();
	return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function store(name: 'snapshots' | 'events', mode: IDBTransactionMode) {
	return (await db()).transaction(name, mode).objectStore(name);
}

export async function saveSnapshot<T extends { stocktake: { id: number } }>(snap: T) {
	await done((await store('snapshots', 'readwrite')).put({ id: snap.stocktake.id, snap }));
}

export async function loadSnapshot<T>(id: number): Promise<T | null> {
	const row = (await done((await store('snapshots', 'readonly')).get(id))) as { snap: T } | undefined;
	return row?.snap ?? null;
}

export async function putEvent(e: QueuedEvent) {
	await done((await store('events', 'readwrite')).put(e));
}

/** Every scan kept for a stocktake, newest first. */
export async function eventsFor(stocktakeId: number): Promise<QueuedEvent[]> {
	const s = await store('events', 'readonly');
	const rows = (await done(s.index('stocktake').getAll(stocktakeId))) as QueuedEvent[];
	return rows.sort((a, b) => b.happenedAt.localeCompare(a.happenedAt));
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

/** True while the phone's storage can be used (private browsing can refuse it). */
export async function storageWorks(): Promise<boolean> {
	try {
		await db();
		return true;
	} catch {
		return false;
	}
}
