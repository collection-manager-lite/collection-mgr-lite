/**
 * User fields: the extra fields Admins add in Settings, User fields (the Team,
 * 10 December 2026). Reads and saves the definitions in `user_field`; values
 * live on each record in a `user_fields` jsonb keyed by the field code.
 *
 * Logic:
 *   - Fields are retired, never deleted, and a retired field keeps its values.
 *   - The record type cannot change after a field is made, and the data type
 *     cannot change once any record holds a value, so stored values always
 *     match their field.
 *   - Names are unique among the active fields of a record type, because CSV
 *     columns are matched by name.
 *   - Restricted fields are for Admins only and never reach the website or
 *     API (the public views also leave them out, see migration 0020).
 *
 * Pure rules (value checks, sections) are in src/lib/user-fields.ts.
 * Links: docs/adr/0017-user-fields-in-jsonb.md, help topic settings-user-fields.
 */

import { and, asc, eq, sql } from 'drizzle-orm';
import {
	USER_FIELD_RECORD_LABELS,
	USER_FIELD_RECORDS,
	USER_FIELD_TYPES,
	validSection,
	visibleUserFields,
	type UserFieldDef,
	type UserFieldRecord,
	type UserFieldType
} from '#lib/user-fields.ts';
import { audit, diff } from './audit';
import { db, schema } from './db';

const uf = schema.userField;

/** Thrown when a user field change breaks a rule; routes show its message to the person. */
export class UserFieldRuleError extends Error {}

type Row = typeof uf.$inferSelect;

function toDef(r: Row): UserFieldDef {
	return {
		id: r.id,
		code: r.code,
		recordType: r.recordType,
		section: r.section,
		name: r.name,
		description: r.description,
		dataType: r.dataType,
		choices: r.choices,
		required: r.required,
		showOnWebsite: r.showOnWebsite,
		showInApi: r.showInApi,
		restricted: r.restricted,
		sortOrder: r.sortOrder,
		active: r.active,
		legacyKey: r.legacyKey
	};
}

/** Every field definition, retired ones included, in order. */
export async function allUserFields(record?: UserFieldRecord): Promise<UserFieldDef[]> {
	const rows = await db()
		.select()
		.from(uf)
		.where(record ? eq(uf.recordType, record) : undefined)
		.orderBy(asc(uf.recordType), asc(uf.sortOrder), asc(uf.name));
	return rows.map(toDef);
}

/**
 * The fields of a record type that a person may see: active ones (plus
 * retired ones when asked), without restricted fields unless they are an Admin.
 */
export async function userFieldsFor(record: UserFieldRecord, role: string | null | undefined, includeRetired = false): Promise<UserFieldDef[]> {
	return visibleUserFields(await allUserFields(record), role === 'admin', includeRetired);
}

/** One field by its code (UF-0001), or null. */
export async function getUserField(code: string): Promise<UserFieldDef | null> {
	const [r] = await db().select().from(uf).where(eq(uf.code, code));
	return r ? toDef(r) : null;
}

/** How many records hold a value for a field. */
export async function userFieldUsage(def: Pick<UserFieldDef, 'code' | 'recordType'>): Promise<number> {
	const table = { object: schema.object, collection: schema.collectionGroup, story: schema.story }[def.recordType];
	const [r] = await db()
		.select({ n: sql<number>`count(*)::int` })
		.from(table)
		.where(sql`${table.userFields} ? ${def.code}`);
	return r?.n ?? 0;
}

/** What an Admin types on the field form. */
export interface UserFieldInput {
	recordType: string;
	section: string;
	name: string;
	description: string;
	dataType: string;
	/** One choice per line (pick lists only). */
	choices: string[];
	required: boolean;
	showOnWebsite: boolean;
	showInApi: boolean;
	restricted: boolean;
}

/** Check a field form and turn it into column values. Pure, so it is unit tested. */
export function checkUserFieldInput(input: UserFieldInput, others: Pick<UserFieldDef, 'code' | 'name' | 'recordType' | 'active'>[], code?: string) {
	const recordType = input.recordType as UserFieldRecord;
	if (!USER_FIELD_RECORDS.includes(recordType)) throw new UserFieldRuleError('Choose where the field goes.');
	const dataType = input.dataType as UserFieldType;
	if (!USER_FIELD_TYPES.includes(dataType)) throw new UserFieldRuleError('Choose a data type.');
	if (!validSection(recordType, input.section)) throw new UserFieldRuleError('Choose a page section.');
	const name = input.name.trim().replace(/\s+/g, ' ');
	if (!name) throw new UserFieldRuleError('Give the field a name.');
	if (name.length > 60) throw new UserFieldRuleError('Keep the name to 60 characters or fewer.');
	if (others.some((o) => o.code !== code && o.active && o.recordType === recordType && o.name.toLowerCase() === name.toLowerCase()))
		throw new UserFieldRuleError(`Another field on ${USER_FIELD_RECORD_LABELS[recordType].toLowerCase()} is already called ${name}. Field names must differ so CSV columns can be matched.`);
	const description = input.description.trim();
	if (description.length > 300) throw new UserFieldRuleError('Keep the description to 300 characters or fewer.');
	let choices: string[] = [];
	if (dataType === 'choice') {
		const seen = new Set<string>();
		for (const c of input.choices.map((x) => x.trim()).filter(Boolean)) {
			if (c.length > 100) throw new UserFieldRuleError(`The choice "${c.slice(0, 30)}..." is too long (100 characters at most).`);
			if (seen.has(c.toLowerCase())) continue;
			seen.add(c.toLowerCase());
			choices.push(c);
		}
		if (!choices.length) throw new UserFieldRuleError('Type at least one choice for a pick list, one per line.');
		if (choices.length > 200) throw new UserFieldRuleError('A pick list can have at most 200 choices.');
	} else choices = [];
	const restricted = input.restricted;
	return {
		recordType,
		section: input.section,
		name,
		description: description || null,
		dataType,
		choices,
		// A tick box is either ticked or not, so it cannot be required.
		required: dataType === 'boolean' ? false : input.required,
		// Restricted fields never go public, so their switches are kept off.
		showOnWebsite: restricted ? false : input.showOnWebsite,
		showInApi: restricted ? false : input.showInApi,
		restricted
	};
}

/** Add a field at the end of its section. Returns its code. */
export async function addUserField(input: UserFieldInput, userId: string): Promise<string> {
	const values = checkUserFieldInput(input, await allUserFields());
	const [{ m }] = await db()
		.select({ m: sql<number | null>`max(${uf.sortOrder})` })
		.from(uf)
		.where(and(eq(uf.recordType, values.recordType), eq(uf.section, values.section)));
	const [row] = await db()
		.insert(uf)
		.values({ ...values, sortOrder: (m ?? 0) + 10, createdBy: userId, updatedBy: userId })
		.returning();
	await audit({ userId, table: 'user_field', recordId: row.id, action: 'create', changes: diff(null, values), note: row.code });
	return row.code;
}

/** Change a field. The record type never changes; the data type only while no record holds a value. */
export async function updateUserField(code: string, input: UserFieldInput, userId: string) {
	const cur = await getUserField(code);
	if (!cur) throw new UserFieldRuleError('That field was not found.');
	const values = checkUserFieldInput({ ...input, recordType: cur.recordType }, await allUserFields(), code);
	if (values.dataType !== cur.dataType && (await userFieldUsage(cur)) > 0)
		throw new UserFieldRuleError('The data type cannot change once records hold a value in this field. Add a new field instead, or retire this one.');
	// Pick list choices may be renamed or removed at any time: records keep the value they have and show it as it was.
	const before = { section: cur.section, name: cur.name, description: cur.description, dataType: cur.dataType, choices: cur.choices, required: cur.required, showOnWebsite: cur.showOnWebsite, showInApi: cur.showInApi, restricted: cur.restricted };
	const { recordType: _recordType, ...rest } = values; // eslint-disable-line @typescript-eslint/no-unused-vars
	const changes = diff(before, rest);
	if (!Object.keys(changes).length) return false;
	// A field moved to another section goes to the end of it.
	let sortOrder = cur.sortOrder;
	if (rest.section !== cur.section) {
		const [{ m }] = await db()
			.select({ m: sql<number | null>`max(${uf.sortOrder})` })
			.from(uf)
			.where(and(eq(uf.recordType, cur.recordType), eq(uf.section, rest.section)));
		sortOrder = (m ?? 0) + 10;
	}
	await db()
		.update(uf)
		.set({ ...rest, sortOrder, updatedBy: userId })
		.where(eq(uf.id, cur.id));
	await audit({ userId, table: 'user_field', recordId: cur.id, action: 'update', changes, note: code });
	return true;
}

/** Retire or restore a field (logical delete). Values stay on the records either way. */
export async function setUserFieldActive(code: string, active: boolean, userId: string) {
	const cur = await getUserField(code);
	if (!cur) throw new UserFieldRuleError('That field was not found.');
	if (cur.active === active) return;
	if (active) {
		const all = await allUserFields(cur.recordType);
		if (all.some((o) => o.code !== code && o.active && o.name.toLowerCase() === cur.name.toLowerCase()))
			throw new UserFieldRuleError(`Another active field is called ${cur.name}. Rename one of them first.`);
	}
	await db().update(uf).set({ active, updatedBy: userId }).where(eq(uf.id, cur.id));
	await audit({ userId, table: 'user_field', recordId: cur.id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } }, note: code });
}

/** Move a field up or down one place within its section. */
export async function moveUserField(code: string, direction: 'up' | 'down', userId: string) {
	const cur = await getUserField(code);
	if (!cur) return;
	const siblings = (await allUserFields(cur.recordType)).filter((f) => f.active && f.section === cur.section);
	const i = siblings.findIndex((s) => s.code === code);
	const j = direction === 'up' ? i - 1 : i + 1;
	if (i < 0 || j < 0 || j >= siblings.length) return;
	[siblings[i], siblings[j]] = [siblings[j], siblings[i]];
	await db().transaction(async (tx) => {
		for (const [n, s] of siblings.entries()) await tx.update(uf).set({ sortOrder: (n + 1) * 10 }).where(eq(uf.id, s.id));
	});
	await audit({ userId, table: 'user_field', recordId: cur.id, action: 'reorder', note: `${code} ${direction}` });
}

/** A field the public may see, from the public_user_field view. */
export interface PublicUserField {
	code: string;
	recordType: UserFieldRecord;
	section: string;
	name: string;
	dataType: UserFieldType;
	sortOrder: number;
	showOnWebsite: boolean;
	showInApi: boolean;
}

/** Definitions of the fields the website or API may show, read only through the public view (ADR 0007). */
export async function publicUserFields(): Promise<PublicUserField[]> {
	const rows = (await db().execute(sql`SELECT * FROM public_user_field ORDER BY record_type, sort_order, name`)) as unknown as Record<string, unknown>[];
	return rows.map((r) => ({
		code: String(r.code),
		recordType: r.record_type as UserFieldRecord,
		section: String(r.section),
		name: String(r.name),
		dataType: r.data_type as UserFieldType,
		sortOrder: Number(r.sort_order),
		showOnWebsite: Boolean(r.show_on_website),
		showInApi: Boolean(r.show_in_api)
	}));
}
