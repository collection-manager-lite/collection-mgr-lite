/** Rights statements, collection groups and valuations. */
import { and, asc, count, desc, eq, ilike, inArray, isNull, max, ne, or, sql } from 'drizzle-orm';
import { likePattern } from '../table';
import { mergeUserFieldValues, userFieldChanges, type UserFieldValue } from '../user-fields';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { findOrCreateParty, setCollectionGroup } from './objects';

/** Thrown when a catalogue change breaks a rule; routes show its message to the person. */
export class CatalogueRuleError extends Error {}

// ---------------------------------------------------------------------------
// Rights statements
// ---------------------------------------------------------------------------

/** Rights statements in their saved order; retired ones only when asked. */
export async function allRights(includeRetired = false) {
	return db()
		.select()
		.from(schema.rights)
		.where(includeRetired ? undefined : eq(schema.rights.active, true))
		.orderBy(asc(schema.rights.sortOrder), asc(schema.rights.label));
}

export interface RightsInput {
	label: string;
	licenceCode: string | null;
	url: string | null;
	holder: string | null;
	notes: string | null;
}

function cleanRights(input: RightsInput): RightsInput {
	const label = input.label.trim();
	if (!label) throw new CatalogueRuleError('Give the rights statement a name.');
	const url = input.url?.trim() || null;
	if (url && !/^https?:\/\//i.test(url)) throw new CatalogueRuleError('The link must start with https:// or http://');
	return { label, licenceCode: input.licenceCode?.trim() || null, url, holder: input.holder?.trim() || null, notes: input.notes?.trim() || null };
}

/** Create (id null) or change a rights statement, and record the change history. */
export async function saveRights(id: number | null, input: RightsInput, userId: string) {
	const v = cleanRights(input);
	if (id === null) {
		const [{ top }] = await db().select({ top: max(schema.rights.sortOrder) }).from(schema.rights);
		const [row] = await db().insert(schema.rights).values({ ...v, sortOrder: (top ?? 0) + 10 }).returning({ id: schema.rights.id });
		await audit({ userId, table: 'rights', recordId: row.id, action: 'create', changes: diff(null, { ...v }) });
		return row.id;
	}
	const [cur] = await db().select().from(schema.rights).where(eq(schema.rights.id, id));
	if (!cur) throw new CatalogueRuleError('Rights statement not found.');
	const changes = diff({ label: cur.label, licenceCode: cur.licenceCode, url: cur.url, holder: cur.holder, notes: cur.notes }, { ...v });
	if (Object.keys(changes).length) {
		await db().update(schema.rights).set(v).where(eq(schema.rights.id, id));
		await audit({ userId, table: 'rights', recordId: id, action: 'update', changes });
	}
	return id;
}

/** Retire or restore a rights statement (logical delete). */
export async function setRightsActive(id: number, active: boolean, userId: string) {
	await db().update(schema.rights).set({ active }).where(eq(schema.rights.id, id));
	await audit({ userId, table: 'rights', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

// ---------------------------------------------------------------------------
// Collection groups
// ---------------------------------------------------------------------------

/** Collection groups with their object counts; retired ones only when asked. */
export async function allGroups(includeRetired = false) {
	const g = schema.collectionGroup;
	return db()
		.select({
			id: g.id,
			name: g.name,
			description: g.description,
			acquisitionReference: g.acquisitionReference,
			visibility: g.visibility,
			active: g.active,
			sourcePartyId: g.sourcePartyId,
			sourceName: schema.party.name,
			objects: count(schema.object.id)
		})
		.from(g)
		.leftJoin(schema.party, eq(schema.party.id, g.sourcePartyId))
		.leftJoin(schema.object, and(eq(schema.object.collectionGroupId, g.id), ne(schema.object.status, 'deleted')))
		.where(includeRetired ? undefined : eq(g.active, true))
		.groupBy(g.id, schema.party.name)
		.orderBy(desc(g.active), asc(g.name));
}

export interface GroupInput {
	name: string;
	description: string | null;
	acquisitionReference: string | null;
	sourceName: string | null;
	visibility: 'public' | 'private' | 'restricted';
	/** User field values to change (code to value, null clears). Fields left out keep their values. */
	userFields?: Record<string, UserFieldValue | null>;
}

/** Create (id null) or change a collection group. A new source name becomes a Contact. */
export async function saveGroup(id: number | null, input: GroupInput, userId: string) {
	const name = input.name.trim();
	if (!name) throw new CatalogueRuleError('Give the collection a name.');
	const sourcePartyId = input.sourceName?.trim() ? await findOrCreateParty({ name: input.sourceName }, userId) : null;
	const v = {
		name,
		description: input.description?.trim() || null,
		acquisitionReference: input.acquisitionReference?.trim() || null,
		sourcePartyId,
		visibility: input.visibility === 'restricted' ? ('private' as const) : input.visibility
	};
	const g = schema.collectionGroup;
	if (id === null) {
		const userFields = mergeUserFieldValues({}, input.userFields ?? {});
		const [row] = await db().insert(g).values({ ...v, userFields, createdBy: userId, updatedBy: userId }).returning({ id: g.id });
		await audit({ userId, table: 'collection_group', recordId: row.id, action: 'create', changes: { ...diff(null, v), ...userFieldChanges({}, userFields) } });
		return row.id;
	}
	const [cur] = await db().select().from(g).where(eq(g.id, id));
	if (!cur) throw new CatalogueRuleError('Collection not found.');
	const changes = diff(
		{ name: cur.name, description: cur.description, acquisitionReference: cur.acquisitionReference, sourcePartyId: cur.sourcePartyId, visibility: cur.visibility },
		v
	);
	const userFields = input.userFields ? mergeUserFieldValues(cur.userFields, input.userFields) : cur.userFields;
	Object.assign(changes, userFieldChanges(cur.userFields, userFields));
	if (Object.keys(changes).length) {
		await db().update(g).set({ ...v, userFields, updatedBy: userId }).where(eq(g.id, id));
		await audit({ userId, table: 'collection_group', recordId: id, action: 'update', changes });
	}
	return id;
}

/** One collection group with its source contact, or null. */
export async function getGroup(id: number) {
	const g = schema.collectionGroup;
	const [row] = await db()
		.select({
			id: g.id,
			name: g.name,
			description: g.description,
			acquisitionReference: g.acquisitionReference,
			visibility: g.visibility,
			active: g.active,
			userFields: g.userFields,
			sourceName: schema.party.name
		})
		.from(g)
		.leftJoin(schema.party, eq(schema.party.id, g.sourcePartyId))
		.where(eq(g.id, id));
	return row ?? null;
}

const memberFields = {
	id: schema.object.id,
	objectNumber: schema.object.objectNumber,
	accessionNumber: schema.object.accessionNumber,
	accessionSortKey: schema.object.accessionSortKey,
	title: schema.object.title,
	status: schema.object.status,
	decision: schema.object.decision,
	visibility: schema.object.visibility,
	parentId: schema.object.parentId,
	parts: schema.object.partsCount,
	primaryMediaId: sql<number | null>`(SELECT m.id FROM ${schema.media} m WHERE m.object_id = ${schema.object.id} AND m.is_primary AND m.active LIMIT 1)`
};

export const MEMBER_SORTS = ['number', 'title', 'status', 'visibility'] as const;
export type MemberSortKey = (typeof MEMBER_SORTS)[number];

export interface MemberQuery {
	sort: MemberSortKey | null;
	dir: 'asc' | 'desc';
	page: number;
	pageSize: number;
	number?: string;
	title?: string;
	status?: string;
	visibility?: string;
}

const MEMBER_STATUSES = ['received', 'under_review', 'accessioned', 'exited'] as const;
const VISIBILITIES = ['public', 'private', 'restricted'] as const;

/**
 * One page of the objects in a collection group, except deleted ones. Paged and sorted in the
 * database so a collection of many thousands of objects still opens quickly.
 */
export async function groupMembers(groupId: number, q: MemberQuery) {
	const o = schema.object;
	const pageSize = Math.min(Math.max(q.pageSize, 1), 200);
	const where = and(
		eq(o.collectionGroupId, groupId),
		ne(o.status, 'deleted'),
		q.number?.trim() ? or(ilike(o.objectNumber, likePattern(q.number)), ilike(o.accessionNumber, likePattern(q.number))) : undefined,
		q.title?.trim() ? ilike(o.title, likePattern(q.title)) : undefined,
		(MEMBER_STATUSES as readonly string[]).includes(q.status ?? '') ? eq(o.status, q.status as (typeof MEMBER_STATUSES)[number]) : undefined,
		(VISIBILITIES as readonly string[]).includes(q.visibility ?? '') ? eq(o.visibility, q.visibility as (typeof VISIBILITIES)[number]) : undefined
	);
	const dirOf = q.dir === 'desc' ? desc : asc;
	const sortCols = {
		number: [o.accessionSortKey, o.objectNumber],
		title: [sql`lower(${o.title})`],
		status: [o.status],
		visibility: [o.visibility]
	}[q.sort ?? 'number'];
	const order = [...sortCols.map((c) => (q.sort ? dirOf(c) : asc(c))), asc(o.id)];
	const [{ total }] = await db().select({ total: count() }).from(o).where(where);
	const pages = Math.max(1, Math.ceil(total / pageSize));
	const page = Math.min(Math.max(q.page, 1), pages);
	const rows = await db()
		.select(memberFields)
		.from(o)
		.where(where)
		.orderBy(...order)
		.limit(pageSize)
		.offset((page - 1) * pageSize);
	return { rows, total, page, pageSize, pages };
}

/** Statuses whose records can still change, so they can join or leave a collection. */
const EDITABLE = ['received', 'under_review', 'accessioned'] as const;

/**
 * Objects that could be added to a collection group: editable, not already in it, matching
 * the object number, accession number or title. Each says which group it is in now, because
 * an object belongs to one group and adding it moves it.
 */
export async function groupCandidates(groupId: number, q: string, limit = 50) {
	const o = schema.object;
	const other = schema.collectionGroup;
	const term = q.trim();
	const rows = await db()
		.select({ ...memberFields, currentGroupId: o.collectionGroupId, currentGroup: other.name })
		.from(o)
		.leftJoin(other, eq(other.id, o.collectionGroupId))
		.where(
			and(
				inArray(o.status, [...EDITABLE]),
				or(isNull(o.collectionGroupId), ne(o.collectionGroupId, groupId)),
				term ? or(ilike(o.objectNumber, likePattern(term)), ilike(o.accessionNumber, likePattern(term)), ilike(o.title, likePattern(term))) : undefined
			)
		)
		.orderBy(asc(o.accessionSortKey), asc(o.objectNumber))
		.limit(limit + 1);
	return { rows: rows.slice(0, limit), more: rows.length > limit };
}

/** Add objects and their parts to a group (moving them out of any other group). Returns how many changed. */
export async function addToGroup(groupId: number, ids: number[], userId: string) {
	if (!ids.length) throw new CatalogueRuleError('Choose at least one object to add.');
	const g = await getGroup(groupId);
	if (!g) throw new CatalogueRuleError('Collection not found.');
	if (!g.active) throw new CatalogueRuleError('This collection is retired. Restore it before adding objects.');
	return setCollectionGroup(ids, groupId, userId);
}

/**
 * Take objects out of a group, with their parts. Only membership changes: the objects themselves are kept.
 * Objects that are not in this group are left alone. Returns how many changed and how many
 * could not change because their records are read only (exited).
 */
export async function removeFromGroup(groupId: number, ids: number[], userId: string) {
	if (!ids.length) throw new CatalogueRuleError('Select at least one object to remove.');
	const o = schema.object;
	const inGroup = await db()
		.select({ id: o.id })
		.from(o)
		.where(and(inArray(o.id, ids), eq(o.collectionGroupId, groupId), ne(o.status, 'deleted')));
	const wanted = inGroup.map((r) => r.id);
	// Exited records are read only, so they (and their parts) stay where they are.
	const before = await db()
		.select({ id: o.id })
		.from(o)
		.where(and(inArray(o.id, wanted.length ? wanted : [0]), eq(o.status, 'exited')));
	const removed = await setCollectionGroup(wanted, null, userId);
	return { removed, skipped: before.length };
}

/** Retire or restore a collection group (logical delete). */
export async function setGroupActive(id: number, active: boolean, userId: string) {
	await db().update(schema.collectionGroup).set({ active, updatedBy: userId }).where(eq(schema.collectionGroup.id, id));
	await audit({ userId, table: 'collection_group', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

// ---------------------------------------------------------------------------
// Valuations (staff only)
// ---------------------------------------------------------------------------

export const VALUATION_TYPES = [
	{ value: 'insurance', label: 'Insurance' },
	{ value: 'market', label: 'Market' },
	{ value: 'replacement', label: 'Replacement' },
	{ value: 'other', label: 'Other' }
] as const;

/** Valuations of one object, newest first. Valuations are staff only and never published. */
export async function valuationsFor(objectId: number) {
	const v = schema.valuation;
	return db()
		.select({
			id: v.id,
			amount: v.amount,
			currency: v.currency,
			valuedOn: v.valuedOn,
			type: v.type,
			valuer: v.valuer,
			notes: v.notes,
			active: v.active,
			firstName: schema.user.firstName,
			lastName: schema.user.lastName
		})
		.from(v)
		.leftJoin(schema.user, eq(schema.user.id, v.createdBy))
		.where(eq(v.objectId, objectId))
		.orderBy(desc(v.active), desc(v.valuedOn), desc(v.id));
}

export interface ValuationInput {
	amount: number;
	currency: string;
	valuedOn: string;
	type: 'insurance' | 'market' | 'replacement' | 'other';
	valuer: string | null;
	notes: string | null;
}

/** Record a valuation against an object. */
export async function addValuation(objectId: number, input: ValuationInput, userId: string) {
	if (!Number.isFinite(input.amount) || input.amount < 0) throw new CatalogueRuleError('Enter an amount of zero or more.');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.valuedOn)) throw new CatalogueRuleError('Enter the date of the valuation.');
	if (!/^[A-Z]{3}$/.test(input.currency)) throw new CatalogueRuleError('Use a three letter currency code, for example AUD.');
	const [row] = await db()
		.insert(schema.valuation)
		.values({ objectId, ...input, valuer: input.valuer?.trim() || null, notes: input.notes?.trim() || null, createdBy: userId, updatedBy: userId })
		.returning({ id: schema.valuation.id });
	await audit({ userId, table: 'valuation', recordId: row.id, action: 'create', changes: diff(null, { objectId, ...input }) });
}

/** Retire or restore a valuation (logical delete). */
export async function setValuationActive(id: number, active: boolean, userId: string) {
	await db().update(schema.valuation).set({ active, updatedBy: userId }).where(eq(schema.valuation.id, id));
	await audit({ userId, table: 'valuation', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}
