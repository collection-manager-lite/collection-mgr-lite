/**
 * Contacts: the people and organisations the collection deals with (the
 * party table). One contact can be a donor, an owner, a lender and a
 * borrower. Contact details are staff only and never published. Contacts
 * are retired, never deleted.
 */
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';

const p = schema.party;
/** Thrown when a contact change breaks a rule; routes show its message to the person. */
export class ContactRuleError extends Error {}

export type ContactKind = (typeof schema.partyKindEnum.enumValues)[number];
export const CONTACT_KINDS: { value: ContactKind; label: string }[] = [
	{ value: 'person', label: 'Person' },
	{ value: 'organisation', label: 'Organisation' },
	{ value: 'unknown', label: 'Not known' }
];

export interface ContactInput {
	name: string;
	kind: ContactKind;
	email: string | null;
	phone: string | null;
	address: string | null;
	notes: string | null;
}

const clean = (v: string | null, max = 2000) => v?.trim().slice(0, max) || null;

function validate(input: ContactInput) {
	const name = input.name.trim();
	if (!name) throw new ContactRuleError('Give the contact a name.');
	const email = clean(input.email, 200);
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ContactRuleError('That email address does not look right.');
	return {
		name: name.slice(0, 200),
		kind: CONTACT_KINDS.some((k) => k.value === input.kind) ? input.kind : 'person',
		email,
		phone: clean(input.phone, 100),
		address: clean(input.address, 1000),
		notes: clean(input.notes, 5000)
	};
}

async function nameTaken(name: string, exceptId: number | null) {
	const rows = await db()
		.select({ id: p.id })
		.from(p)
		.where(and(sql`lower(${p.name}) = ${name.toLowerCase()}`, eq(p.active, true), exceptId ? ne(p.id, exceptId) : undefined))
		.limit(1);
	return rows.length > 0;
}

/** Every contact with how many objects and loans it is linked to. */
export async function listContacts() {
	return db()
		.select({
			id: p.id,
			name: p.name,
			kind: p.kind,
			email: p.email,
			phone: p.phone,
			active: p.active,
			loans: sql<number>`(SELECT count(*)::int FROM "loan" l WHERE l.party_id = "party"."id")`,
			objects: sql<number>`(SELECT count(*)::int FROM "object" o WHERE (o.entry_party_id = "party"."id" OR o.acquisition_party_id = "party"."id") AND o.status <> 'deleted')`
		})
		.from(p)
		.orderBy(desc(p.active), asc(sql`lower(${p.name})`));
}

/** Active contacts for pickers (borrower, lender). */
export async function contactOptions() {
	return db()
		.select({ id: p.id, name: p.name, kind: p.kind })
		.from(p)
		.where(eq(p.active, true))
		.orderBy(asc(sql`lower(${p.name})`))
		.limit(5000);
}

/** One contact with the objects and loans linked to it, or null. */
export async function getContact(id: number) {
	const [row] = await db().select().from(p).where(eq(p.id, id));
	if (!row) return null;
	const objects = await db()
		.select({ id: schema.object.id, objectNumber: schema.object.objectNumber, accessionNumber: schema.object.accessionNumber, title: schema.object.title, status: schema.object.status })
		.from(schema.object)
		.where(
			and(
				sql`(${schema.object.entryPartyId} = ${id} OR ${schema.object.acquisitionPartyId} = ${id})`,
				ne(schema.object.status, 'deleted')
			)
		)
		.orderBy(asc(schema.object.objectNumber))
		.limit(200);
	return { contact: row, objects };
}

/** Create a contact. Names must be unique so the same person is not entered twice. */
export async function createContact(input: ContactInput, userId: string) {
	const v = validate(input);
	if (await nameTaken(v.name, null)) throw new ContactRuleError(`There is already a contact called ${v.name}.`);
	const [row] = await db()
		.insert(p)
		.values({ ...v, createdBy: userId, updatedBy: userId })
		.returning({ id: p.id });
	await audit({ userId, table: 'party', recordId: row.id, action: 'create', changes: diff(null, v) });
	return row.id;
}

/** Change a contact and record the change history. */
export async function updateContact(id: number, input: ContactInput, userId: string) {
	const [row] = await db().select().from(p).where(eq(p.id, id));
	if (!row) throw new ContactRuleError('Contact not found.');
	const v = validate(input);
	if (await nameTaken(v.name, id)) throw new ContactRuleError(`There is already a contact called ${v.name}.`);
	const before = Object.fromEntries(Object.keys(v).map((k) => [k, (row as Record<string, unknown>)[k]]));
	const changes = diff(before, v);
	if (!Object.keys(changes).length) return false;
	await db()
		.update(p)
		.set({ ...v, updatedBy: userId, updatedAt: new Date() })
		.where(eq(p.id, id));
	await audit({ userId, table: 'party', recordId: id, action: 'update', changes });
	return true;
}

/** Retire or restore a contact (logical delete). A contact on an unfinished loan cannot be retired. */
export async function setContactActive(id: number, active: boolean, userId: string) {
	const [row] = await db().select({ name: p.name }).from(p).where(eq(p.id, id));
	if (!row) throw new ContactRuleError('Contact not found.');
	if (!active) {
		const [open] = await db()
			.select({ n: sql<number>`count(*)::int` })
			.from(schema.loan)
			.where(and(eq(schema.loan.partyId, id), sql`${schema.loan.status} IN ('requested', 'agreed', 'active')`));
		if ((open?.n ?? 0) > 0) throw new ContactRuleError('This contact has a loan that is not finished yet, so it cannot be retired.');
	} else if (await nameTaken(row.name, id)) {
		throw new ContactRuleError(`Another active contact is already called ${row.name}. Rename one of them first.`);
	}
	await db().update(p).set({ active, updatedBy: userId, updatedAt: new Date() }).where(eq(p.id, id));
	await audit({ userId, table: 'party', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}
