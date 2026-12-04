/**
 * A small in-memory cache for numbers that are slow to count on a large collection
 * (dashboard counts, open API totals). Only counts go here, never rows: a record made
 * Private must disappear from the API at once, and rows are always read live.
 */

/** How long a cached count is reused, in seconds (agreed with Kevin, 2026-12-04). */
export const COUNT_CACHE_SECONDS = 60;

const MAX_ENTRIES = 500;
const store = new Map<string, { at: number; value: Promise<unknown> }>();

/**
 * The value for `key` if it was worked out within `seconds`, otherwise run `fn` and keep
 * its result. Callers asking at the same moment share one run. A failed run is not kept.
 */
export function cached<T>(key: string, fn: () => Promise<T>, seconds = COUNT_CACHE_SECONDS): Promise<T> {
	const now = Date.now();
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
