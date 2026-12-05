/**
 * Remembers each person's table view (sorting, filters, page size, hidden columns) in
 * localStorage, keyed by user and table id, so a list looks the same on the next visit.
 * Storage errors (private browsing, full storage) are ignored: the table just starts fresh.
 */

import { browser } from '$app/env';

/** What a table remembers for one person in this browser. */
export interface SavedTable {
	sorting?: { id: string; desc: boolean }[];
	filters?: { id: string; value: string }[];
	pageSize?: number;
	hidden?: string[];
	/** Server paged tables: the address parameters of the last view. */
	params?: Record<string, string>;
}

const storageKey = (userId: string, tableId: string) => `cml.table.v1.${userId}.${tableId}`;

/** The saved view for one table, or null when there is none or it cannot be read. */
export function loadTable(userId: string, tableId: string): SavedTable | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(storageKey(userId, tableId));
		const v = raw ? JSON.parse(raw) : null;
		return v && typeof v === 'object' ? (v as SavedTable) : null;
	} catch {
		return null;
	}
}

/** Merge changes into the saved view for one table. */
export function patchTable(userId: string, tableId: string, patch: SavedTable) {
	if (!browser) return;
	try {
		const next = { ...(loadTable(userId, tableId) ?? {}), ...patch };
		localStorage.setItem(storageKey(userId, tableId), JSON.stringify(next));
	} catch {
		// Private windows and full storage: the table still works, it just forgets.
	}
}

/** Forget the saved view for one table (the Reset view button). */
export function clearTable(userId: string, tableId: string) {
	if (!browser) return;
	try {
		localStorage.removeItem(storageKey(userId, tableId));
	} catch {
		// Nothing to do.
	}
}
