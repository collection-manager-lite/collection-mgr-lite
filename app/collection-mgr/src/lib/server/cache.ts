/**
 * A small in-memory cache for numbers that are slow to count on a large collection
 * (dashboard counts, open API totals). Only counts go here, never rows: a record made
 * Private must disappear from the API at once, and rows are always read live.
 */

import { getSetting } from './settings';

/** How long counts are reused, from Settings, Defaults (60 seconds at install; 0 counts every time). */
export async function countCacheSeconds(): Promise<number> {
	const s = (await getSetting('records')).countCacheSeconds;
	return Number.isFinite(s) && s >= 0 ? s : 60;
}

const MAX_ENTRIES = 500;
const store = new Map<string, { at: number; value: Promise<unknown> }>();

/**
 * The value for `key` if it was worked out within `seconds`, otherwise run `fn` and keep
 * its result. Callers asking at the same moment share one run. A failed run is not kept.
 */
export function cached<T>(key: string, fn: () => Promise<T>, seconds: number): Promise<T> {
	const now = Date.now();
	if (seconds <= 0) return fn();
	const hit = store.get(key);
	if (hit && now - hit.at < seconds * 1000) return hit.value as Promise<T>;
	const value = fn();
	store.set(key, { at: now, value });
	value.catch(() => {
		if (store.get(key)?.value === value) store.delete(key);
	});
	if (store.size > MAX_ENTRIES) {
		for (const [k, v] of store) if (now - v.at >= seconds * 1000 || store.size > MAX_ENTRIES) store.delete(k);
	}
	return value;
}

/** Forget cached values whose key starts with `prefix` (or everything). */
export function clearCached(prefix = '') {
	for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
