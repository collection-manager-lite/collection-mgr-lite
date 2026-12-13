/**
 * Pick lists (object type, materials, condition, hazard types and the various reasons) that Admins
 * manage in Settings, Pick lists. Items are retired, never deleted, so old records keep their values.
 * Lists marked `hasNote` also keep a short note per item: hazard types use it for the handling
 * note shown in an object's hazard warning (the Team, 13 December 2026).
 */

import { and, asc, eq, inArray, max } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';

export type LookupList = (typeof schema.lookupListEnum.enumValues)[number];

export interface LookupItem {
	id: number;
	label: string;
	active: boolean;
	sortOrder: number;
	/** Handling note (hazard types) or null. */
	note: string | null;
}

/** The lists Admins manage, in menu order. `hasNote` lists show a note box for each item. */
export const LOOKUP_LISTS: { list: LookupList; label: string; hint: string; hasNote?: boolean; noteLabel?: string }[] = [
	{ list: 'object_type', label: 'Object types', hint: 'What kind of thing an object is.' },
	{ list: 'material', label: 'Materials', hint: 'What objects are made of. An object can have several.' },
	{ list: 'condition', label: 'Condition', hint: 'Labels for the condition of an object, best first.' },
	{
		list: 'hazard',
		label: 'Hazard types',
		hint: 'Hazards that need special handling. An object can have several; any of them shows a warning on the record and a hazard icon on its labels.',
		hasNote: true,
		noteLabel: 'Handling note'
	},
	{ list: 'entry_reason', label: 'Entry reasons', hint: 'Why an object has come in, chosen in Object entry.' },
	{ list: 'acquisition_method', label: 'Acquisition methods', hint: 'How an object was acquired, chosen when accessioning.' },
	{ list: 'restricted_reason', label: 'Restricted reasons', hint: 'Why a record is Restricted. Shown as a warning to staff.' },
	{ list: 'exit_reason', label: 'Exit reasons', hint: 'Why an object leaves the collection, chosen when an exit is started.' }
];

/** All values of the given lists, including retired ones (old records still show them). */
export async function getLookups(lists: LookupList[]): Promise<Record<LookupList, LookupItem[]>> {
	const rows = await db()
		.select({
			id: schema.lookup.id,
			list: schema.lookup.list,
			label: schema.lookup.label,
			active: schema.lookup.active,
			sortOrder: schema.lookup.sortOrder,
			note: schema.lookup.note
		})
		.from(schema.lookup)
		.where(inArray(schema.lookup.list, lists))
		.orderBy(asc(schema.lookup.sortOrder), asc(schema.lookup.label));
	const out = Object.fromEntries(lists.map((l) => [l, [] as LookupItem[]])) as Record<LookupList, LookupItem[]>;
	for (const r of rows) out[r.list].push({ id: r.id, label: r.label, active: r.active, sortOrder: r.sortOrder, note: r.note });
	return out;
}

/** Thrown when a pick list change breaks a rule; routes show its message to the person. */
export class LookupRuleError extends Error {}

/** Add an item to the end of a pick list, with an optional note (hazard types). Duplicates are refused. */
export async function addLookup(list: LookupList, label: string, userId: string, note?: string | null) {
	const l = label.trim();
	if (!l) throw new LookupRuleError('Enter a value.');
	const existing = await db()
		.select({ id: schema.lookup.id, active: schema.lookup.active })
		.from(schema.lookup)
		.where(and(eq(schema.lookup.list, list), eq(schema.lookup.label, l)));
	if (existing.length) throw new LookupRuleError(existing[0].active ? 'That value is already in the list.' : 'That value is retired. Restore it instead.');
	const [{ m }] = await db().select({ m: max(schema.lookup.sortOrder) }).from(schema.lookup).where(eq(schema.lookup.list, list));
	const [row] = await db()
		.insert(schema.lookup)
		.values({ list, label: l, note: cleanNote(note), sortOrder: (m ?? 0) + 10 })
		.returning();
	await audit({ userId, table: 'lookup', recordId: row.id, action: 'create', changes: diff(null, { list, label: l, note: row.note }) });
	return row;
}

/** Longest note kept; notes are a sentence or two, shown in a warning box. */
export const LOOKUP_NOTE_MAX = 500;

function cleanNote(note: string | null | undefined) {
	const n = (note ?? '').trim().slice(0, LOOKUP_NOTE_MAX);
	return n || null;
}

/**
 * Rename a pick list item; records that use it show the new name. When `note` is given
 * (lists with notes), the note is saved too; an empty note clears it.
 */
export async function renameLookup(id: number, label: string, userId: string, note?: string | null) {
	const l = label.trim();
	if (!l) throw new LookupRuleError('Enter a value.');
	const [cur] = await db().select().from(schema.lookup).where(eq(schema.lookup.id, id));
	if (!cur) throw new LookupRuleError('Value not found.');
	if (note !== undefined) {
		const n = cleanNote(note);
		if (n !== cur.note) {
			await db().update(schema.lookup).set({ note: n }).where(eq(schema.lookup.id, id));
			await audit({ userId, table: 'lookup', recordId: id, action: 'update', changes: diff({ note: cur.note }, { note: n }) });
		}
	}
	if (cur.label === l) return;
	const clash = await db()
		.select({ id: schema.lookup.id })
		.from(schema.lookup)
		.where(and(eq(schema.lookup.list, cur.list), eq(schema.lookup.label, l)));
	if (clash.length) throw new LookupRuleError('That value is already in the list.');
	await db().update(schema.lookup).set({ label: l }).where(eq(schema.lookup.id, id));
	await audit({ userId, table: 'lookup', recordId: id, action: 'update', changes: diff({ label: cur.label }, { label: l }) });
}

/** Retire or restore a pick list item (logical delete). */
export async function setLookupActive(id: number, active: boolean, userId: string) {
	await db().update(schema.lookup).set({ active }).where(eq(schema.lookup.id, id));
	await audit({ userId, table: 'lookup', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

/** Move a pick list item up or down one place. */
export async function moveLookup(id: number, direction: 'up' | 'down', userId: string) {
	const [cur] = await db().select().from(schema.lookup).where(eq(schema.lookup.id, id));
	if (!cur) return;
	const siblings = await db()
		.select()
		.from(schema.lookup)
		.where(and(eq(schema.lookup.list, cur.list), eq(schema.lookup.active, true)))
		.orderBy(asc(schema.lookup.sortOrder), asc(schema.lookup.label));
	const i = siblings.findIndex((s) => s.id === id);
	const j = direction === 'up' ? i - 1 : i + 1;
	if (i < 0 || j < 0 || j >= siblings.length) return;
	[siblings[i], siblings[j]] = [siblings[j], siblings[i]];
	await db().transaction(async (tx) => {
		for (const [n, s] of siblings.entries()) await tx.update(schema.lookup).set({ sortOrder: (n + 1) * 10 }).where(eq(schema.lookup.id, s.id));
	});
	await audit({ userId, table: 'lookup', recordId: id, action: 'reorder', note: direction });
}
