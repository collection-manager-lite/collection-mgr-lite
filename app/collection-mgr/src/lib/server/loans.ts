/**
 * Loans in and out (Spectrum: Loans in, Loans out), simplified.
 *
 * One loan covers any number of objects, lent to a borrower (out) or
 * borrowed from a lender (in). Borrowers and lenders are Contacts (the party
 * table). Statuses, with no approval step:
 *
 *   requested > agreed > active (Out or In) > returned > closed
 *   requested or agreed > cancelled
 *
 * Mark as out moves each object (and its parts) to the system On loan
 * location and remembers where it was; Mark as returned puts it back.
 * Borrowed objects are recorded on the loan as Received objects, move to a
 * chosen location when they arrive, and leave through Object exit (Return
 * to owner) when the loan is returned. Nothing is ever deleted.
 */
import { formatSequenceNumber } from '#lib/numbering.ts';
import { todayIn } from '#lib/format.ts';
import { and, asc, desc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { likePattern } from '../table';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { returnReasonId } from './exits';
import { currentLoanNumberSql } from './loan-sql';
import { deleteObject, findOrCreateParty, recordEntry, withParts } from './objects';
import { getSetting, getSettings } from './settings';

const l = schema.loan;
const lo = schema.loanObject;
const o = schema.object;

/** Thrown when a loan change breaks a rule; routes show its message to the person. */
export class LoanRuleError extends Error {}

export type LoanDirection = (typeof schema.loanDirectionEnum.enumValues)[number];
export type LoanStatus = (typeof schema.loanStatusEnum.enumValues)[number];
export const LOAN_STATUSES: LoanStatus[] = ['requested', 'agreed', 'active', 'returned', 'closed', 'cancelled'];

/** Status names people see. Active reads Out or In depending on the direction. */
export function loanStatusLabel(direction: LoanDirection, status: LoanStatus): string {
	if (status === 'active') return direction === 'out' ? 'Out' : 'In';
	return { requested: 'Requested', agreed: 'Agreed', returned: 'Returned', closed: 'Closed', cancelled: 'Cancelled' }[status];
}

/** Statuses where objects can still be added or removed. */
const EDITABLE_OBJECTS: LoanStatus[] = ['requested', 'agreed'];
/** Statuses where the loan is finished and read only. */
const FINISHED: LoanStatus[] = ['closed', 'cancelled'];

async function nextLoanNumber(direction: LoanDirection): Promise<string> {
	const { loanOutPrefix, loanInPrefix, loanDigits } = await getSetting('numbering');
	const seq = direction === 'out' ? 'loan_out_number_seq' : 'loan_in_number_seq';
	const prefix = direction === 'out' ? loanOutPrefix : loanInPrefix;
	// A prefix change never renames old loans, so skip any number already taken.
	for (;;) {
		const [{ n }] = (await db().execute(sql`SELECT nextval(${seq})::int AS n`)) as unknown as { n: number }[];
		const num = formatSequenceNumber(prefix, loanDigits, n);
		const taken = await db().select({ id: l.id }).from(l).where(eq(l.loanNumber, num));
		if (!taken.length) return num;
	}
}

// ---------------------------------------------------------------------------
// Create and edit
// ---------------------------------------------------------------------------

export interface LoanInput {
	partyId: number | null;
	partyName: string | null;
	contactName: string | null;
	purpose: string | null;
	venue: string | null;
	startDate: string | null;
	dueDate: string | null;
	insuranceValue: number | null;
	insuranceCurrency: string | null;
	insuranceNote: string | null;
	creditLine: string | null;
	conditions: string | null;
	notes: string | null;
}

const clean = (v: string | null | undefined, max = 2000) => v?.trim().slice(0, max) || null;

async function partyFor(input: LoanInput, userId: string) {
	if (input.partyId) {
		const [p] = await db().select({ id: schema.party.id, name: schema.party.name }).from(schema.party).where(eq(schema.party.id, input.partyId));
		if (p) return p;
	}
	const name = input.partyName?.trim();
	if (!name) throw new LoanRuleError('Choose the borrower or lender from Contacts, or type a new name.');
	const id = await findOrCreateParty({ name, kind: 'organisation' }, userId);
	return { id: id!, name };
}

function checkDates(startDate: string | null, dueDate: string | null) {
	if (startDate && dueDate && dueDate < startDate) throw new LoanRuleError('The due back date is before the start date.');
}

function fields(input: LoanInput) {
	if (input.insuranceValue !== null && (input.insuranceValue < 0 || !Number.isFinite(input.insuranceValue)))
		throw new LoanRuleError('Enter the insurance value as a number, or leave it blank.');
	checkDates(input.startDate, input.dueDate);
	return {
		contactName: clean(input.contactName, 200),
		purpose: clean(input.purpose, 300),
		venue: clean(input.venue, 300),
		startDate: input.startDate,
		dueDate: input.dueDate,
		insuranceValue: input.insuranceValue,
		insuranceCurrency: input.insuranceValue !== null ? clean(input.insuranceCurrency, 3)?.toUpperCase() ?? null : null,
		insuranceNote: clean(input.insuranceNote, 500),
		creditLine: clean(input.creditLine, 300),
		conditions: clean(input.conditions, 5000),
		notes: clean(input.notes, 5000)
	};
}

/** Create a loan out or in with its next loan number. */
export async function createLoan(direction: LoanDirection, input: LoanInput, userId: string) {
	const party = await partyFor(input, userId);
	const { regional, loans } = await getSettings('regional', 'loans');
	const f = fields(input);
	if (direction === 'in' && !f.creditLine) f.creditLine = loans.creditLineTemplate.replaceAll('{lender}', party.name).trim() || null;
	if (direction === 'out') f.creditLine = null;
	if (f.insuranceValue !== null && !f.insuranceCurrency) f.insuranceCurrency = regional.currency;
	const loanNumber = await nextLoanNumber(direction);
	const [row] = await db()
		.insert(l)
		.values({ loanNumber, direction, status: 'requested', partyId: party.id, ...f, createdBy: userId, updatedBy: userId })
		.returning({ id: l.id, loanNumber: l.loanNumber });
	await audit({ userId, table: 'loan', recordId: row.id, action: 'create', changes: diff(null, { loanNumber, direction, party: party.name, status: 'requested' }) });
	return row;
}

async function loanRow(id: number) {
	const [row] = await db().select().from(l).where(eq(l.id, id));
	if (!row) throw new LoanRuleError('Loan not found.');
	return row;
}

/** Change a loan's details. Finished loans are read only. */
export async function updateLoan(id: number, input: LoanInput, userId: string) {
	const row = await loanRow(id);
	if (FINISHED.includes(row.status)) throw new LoanRuleError('This loan is finished, so it is read only.');
	const party = await partyFor(input, userId);
	const f = fields(input);
	if (row.direction === 'out') f.creditLine = null;
	if (f.insuranceValue !== null && !f.insuranceCurrency) f.insuranceCurrency = (await getSetting('regional')).currency;
	const next = { partyId: party.id, ...f };
	const before = Object.fromEntries(Object.keys(next).map((k) => [k, (row as Record<string, unknown>)[k]]));
	const changes = diff(before, next);
	if (!Object.keys(changes).length) return false;
	await db()
		.update(l)
		.set({ ...next, updatedBy: userId })
		.where(eq(l.id, id));
	await audit({ userId, table: 'loan', recordId: id, action: 'update', changes });
	return true;
}

// ---------------------------------------------------------------------------
// Objects on a loan
// ---------------------------------------------------------------------------

async function activeObjectIds(loanId: number): Promise<number[]> {
	const rows = await db()
		.select({ id: lo.objectId })
		.from(lo)
		.where(and(eq(lo.loanId, loanId), eq(lo.active, true)));
	return rows.map((r) => r.id);
}

/** Objects on another loan that is not finished, with that loan's number. */
async function onOtherOpenLoan(ids: number[], loanId: number): Promise<Map<number, string>> {
	if (!ids.length) return new Map();
	const rows = await db()
		.select({ objectId: lo.objectId, loanNumber: l.loanNumber })
		.from(lo)
		.innerJoin(l, eq(l.id, lo.loanId))
		.where(and(inArray(lo.objectId, ids), eq(lo.active, true), ne(l.id, loanId), inArray(l.status, ['requested', 'agreed', 'active'])));
	return new Map(rows.map((r) => [r.objectId, r.loanNumber]));
}

async function linkObjects(loanId: number, objectIds: number[], userId: string) {
	const already = new Set(await activeObjectIds(loanId));
	const fresh = objectIds.filter((id) => !already.has(id));
	const [{ top }] = (await db().execute(sql`SELECT coalesce(max(sort_order), 0)::int AS top FROM "loan_object" WHERE loan_id = ${loanId}`)) as unknown as {
		top: number;
	}[];
	let sort = top;
	for (const objectId of fresh) {
		sort += 10;
		await db().insert(lo).values({ loanId, objectId, sortOrder: sort, createdBy: userId, updatedBy: userId });
	}
	return fresh;
}

/** Loans out: add objects you own (and their parts). Returns how many were added. */
export async function addObjects(loanId: number, ids: number[], userId: string) {
	if (!ids.length) throw new LoanRuleError('Choose at least one object to add.');
	const loan = await loanRow(loanId);
	if (loan.direction !== 'out') throw new LoanRuleError('Borrowed objects are recorded on the loan with Record borrowed objects.');
	if (!EDITABLE_OBJECTS.includes(loan.status)) throw new LoanRuleError('Objects can only be added while the loan is Requested or Agreed.');
	const all = await withParts(ids);
	const rows = await db().select({ id: o.id, status: o.status, started: o.exitStartedAt, objectNumber: o.objectNumber }).from(o).where(inArray(o.id, all));
	const busy = await onOtherOpenLoan(all, loanId);
	const ok = rows.filter((r) => r.status === 'accessioned' && !r.started && !busy.has(r.id));
	if (!ok.length) {
		const first = rows.find((r) => busy.has(r.id));
		if (first) throw new LoanRuleError(`${first.objectNumber} is already on loan ${busy.get(first.id)}.`);
		throw new LoanRuleError('Only accessioned objects that are not leaving can be lent.');
	}
	const added = await linkObjects(loanId, ok.map((r) => r.id), userId);
	if (added.length) await audit({ userId, table: 'loan', recordId: loanId, action: 'add-objects', changes: { objects: { before: null, after: added } } });
	return { added: added.length, skipped: rows.length - ok.length };
}

/** Loans in: record the borrowed objects as new Received objects, from the lender. */
export async function recordBorrowed(
	loanId: number,
	items: { title: string; description: string | null; objectTypeId: number | null }[],
	userId: string
) {
	const loan = await loanRow(loanId);
	if (loan.direction !== 'in') throw new LoanRuleError('Use Add objects for a loan out.');
	if (!EDITABLE_OBJECTS.includes(loan.status)) throw new LoanRuleError('Objects can only be recorded while the loan is Requested or Agreed.');
	const reasons = await db()
		.select({ id: schema.lookup.id, label: schema.lookup.label })
		.from(schema.lookup)
		.where(and(eq(schema.lookup.list, 'entry_reason'), eq(schema.lookup.active, true)));
	const reasonId = reasons.find((r) => /loan/i.test(r.label))?.id ?? null;
	const { regional } = await getSettings('regional');
	const created = await recordEntry(
		{
			party: { id: loan.partyId, name: '' },
			entryDate: loan.startDate ?? todayIn(regional.timeZone),
			entryReasonId: reasonId,
			entryNote: `Borrowed on loan ${loan.loanNumber}.`,
			locationId: null,
			objects: items
		},
		userId
	);
	const ids = created.objects.map((x) => x.id);
	await linkObjects(loanId, ids, userId);
	await audit({ userId, table: 'loan', recordId: loanId, action: 'add-objects', changes: { objects: { before: null, after: ids } } });
	return created.objects.length;
}

/**
 * Take objects (and their parts) off a loan while it is Requested or Agreed. Borrowed objects
 * were recorded only for this loan, so they are marked Deleted (entered in error) as well.
 */
export async function removeObjects(loanId: number, ids: number[], userId: string) {
	if (!ids.length) throw new LoanRuleError('Select at least one object to remove.');
	const loan = await loanRow(loanId);
	if (!EDITABLE_OBJECTS.includes(loan.status)) throw new LoanRuleError('Objects can only be removed while the loan is Requested or Agreed.');
	const onLoan = new Set(await activeObjectIds(loanId));
	const all = (await withParts(ids)).filter((id) => onLoan.has(id));
	if (!all.length) return 0;
	await db()
		.update(lo)
		.set({ active: false, updatedBy: userId, updatedAt: new Date() })
		.where(and(eq(lo.loanId, loanId), inArray(lo.objectId, all), eq(lo.active, true)));
	if (loan.direction === 'in') {
		for (const id of all) await deleteObject(id, `Removed from loan ${loan.loanNumber} before it arrived.`, userId).catch(() => {});
	}
	await audit({ userId, table: 'loan', recordId: loanId, action: 'remove-objects', changes: { objects: { before: all, after: null } } });
	return all.length;
}

/** Objects that could be added to a loan out, for the picker. */
export async function loanCandidates(loanId: number, q: string, limit = 50) {
	const term = q.trim();
	const rows = await db()
		.select({
			id: o.id,
			objectNumber: o.objectNumber,
			accessionNumber: o.accessionNumber,
			title: o.title,
			parts: o.partsCount,
			primaryMediaId: sql<number | null>`(SELECT m.id FROM ${schema.media} m WHERE m.object_id = "object"."id" AND m.is_primary AND m.active LIMIT 1)`,
			otherLoan: sql<string | null>`(SELECT l2.loan_number FROM "loan_object" lo2 JOIN "loan" l2 ON l2.id = lo2.loan_id WHERE lo2.object_id = "object"."id" AND lo2.active AND l2.id <> ${loanId} AND l2.status IN ('requested', 'agreed', 'active') LIMIT 1)`
		})
		.from(o)
		.where(
			and(
				eq(o.status, 'accessioned'),
				sql`${o.exitStartedAt} IS NULL`,
				sql`NOT EXISTS (SELECT 1 FROM "loan_object" lo3 WHERE lo3.object_id = ${o.id} AND lo3.loan_id = ${loanId} AND lo3.active)`,
				term ? or(ilike(o.objectNumber, likePattern(term)), ilike(o.accessionNumber, likePattern(term)), ilike(o.title, likePattern(term))) : undefined
			)
		)
		.orderBy(asc(o.accessionSortKey), asc(o.objectNumber))
		.limit(limit + 1);
	return { rows: rows.slice(0, limit), more: rows.length > limit };
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------

export interface StatusInput {
	date: string | null;
	note: string | null;
	/** Mark as in: where borrowed objects go. Mark as returned (loan out): one place for everything, instead of where each came from. */
	locationId: number | null;
}

const ALLOWED: Record<LoanStatus, LoanStatus[]> = {
	requested: ['agreed', 'active', 'cancelled'],
	agreed: ['active', 'cancelled'],
	active: ['returned'],
	returned: ['closed'],
	closed: [],
	cancelled: []
};

/** The statuses a loan may move to next. */
export function nextStatuses(status: LoanStatus): LoanStatus[] {
	return ALLOWED[status];
}

async function assertLocation(id: number) {
	const [loc] = await db().select({ active: schema.location.active }).from(schema.location).where(eq(schema.location.id, id));
	if (!loc?.active) throw new LoanRuleError('Choose an active location.');
}

async function moveOne(objectId: number, from: number | null, to: number, reason: string, userId: string) {
	await db().update(o).set({ currentLocationId: to, updatedBy: userId }).where(eq(o.id, objectId));
	await db().insert(schema.movement).values({ objectId, fromLocationId: from, toLocationId: to, movedBy: userId, reason });
	await audit({ userId, table: 'object', recordId: objectId, action: 'move', changes: { currentLocationId: { before: from, after: to } }, note: reason });
}

/**
 * Move a loan to a new status, moving its objects (Mark as out, Mark as returned) and recording the change history.
 * @throws LoanRuleError when the step is not allowed from the current status.
 */
export async function changeStatus(loanId: number, to: LoanStatus, input: StatusInput, userId: string) {
	const loan = await loanRow(loanId);
	if (!ALLOWED[loan.status].includes(to)) {
		throw new LoanRuleError(`A ${loanStatusLabel(loan.direction, loan.status)} loan cannot be marked ${loanStatusLabel(loan.direction, to)}.`);
	}
	const { regional, loans, records } = await getSettings('regional', 'loans', 'records');
	const date = input.date ?? todayIn(regional.timeZone);
	const note = clean(input.note, 1000);
	const lines = await db()
		.select({ id: lo.id, objectId: lo.objectId, previousLocationId: lo.previousLocationId, status: o.status, locationId: o.currentLocationId, objectNumber: o.objectNumber })
		.from(lo)
		.innerJoin(o, eq(o.id, lo.objectId))
		.where(and(eq(lo.loanId, loanId), eq(lo.active, true)));
	const live = lines.filter((x) => x.status !== 'deleted' && x.status !== 'exited');
	const patch: Partial<typeof l.$inferInsert> = { status: to, updatedBy: userId };

	if (to === 'agreed') patch.agreedOn = date;
	if (to === 'closed') patch.closedOn = date;
	if (to === 'cancelled') {
		patch.cancelledOn = date;
		if (loan.direction === 'in') {
			for (const x of live) await deleteObject(x.objectId, `Loan ${loan.loanNumber} was cancelled before the objects arrived.`, userId).catch(() => {});
		}
	}

	if (to === 'active') {
		if (!live.length) throw new LoanRuleError(loan.direction === 'out' ? 'Add the objects being lent first.' : 'Record the borrowed objects first.');
		patch.activeOn = date;
		if (loan.direction === 'out') {
			const onLoanId = loans.onLoanLocationId;
			if (!onLoanId) throw new LoanRuleError('The On loan location is missing. An Admin should check Locations.');
			const busy = await onOtherActive(live.map((x) => x.objectId), loanId);
			if (busy.size) {
				const first = live.find((x) => busy.has(x.objectId))!;
				throw new LoanRuleError(`${first.objectNumber} is out on loan ${busy.get(first.objectId)} at the moment.`);
			}
			for (const x of live) {
				if (x.locationId !== onLoanId) {
					await db().update(lo).set({ previousLocationId: x.locationId, updatedBy: userId, updatedAt: new Date() }).where(eq(lo.id, x.id));
					await moveOne(x.objectId, x.locationId, onLoanId, `Loan out ${loan.loanNumber}`, userId);
				}
				await db().insert(schema.procedureEvent).values({ objectId: x.objectId, type: 'loan_out', eventDate: date, userId, notes: note, details: { loanId, loanNumber: loan.loanNumber } });
			}
		} else {
			const dest = input.locationId ?? records.intakeLocationId;
			if (!dest) throw new LoanRuleError('Choose where the borrowed objects are going.');
			await assertLocation(dest);
			if (dest === loans.onLoanLocationId) throw new LoanRuleError('Choose a location in your building, not On loan.');
			for (const x of live) {
				await db().update(o).set({ entryDate: date, updatedBy: userId }).where(eq(o.id, x.objectId));
				if (x.locationId !== dest) await moveOne(x.objectId, x.locationId, dest, `Arrived on loan ${loan.loanNumber}`, userId);
				await db().insert(schema.procedureEvent).values({ objectId: x.objectId, type: 'loan_in', eventDate: date, userId, notes: note, details: { loanId, loanNumber: loan.loanNumber } });
			}
		}
	}

	if (to === 'returned') {
		patch.returnedOn = date;
		if (loan.direction === 'out') {
			if (input.locationId) {
				await assertLocation(input.locationId);
				if (input.locationId === loans.onLoanLocationId) throw new LoanRuleError('Choose where the objects are going back to.');
			}
			for (const x of live) {
				const back = input.locationId ?? x.previousLocationId ?? records.intakeLocationId;
				if (back && back !== x.locationId) await moveOne(x.objectId, x.locationId, back, `Returned from loan ${loan.loanNumber}`, userId);
				await db().insert(schema.procedureEvent).values({ objectId: x.objectId, type: 'loan_return', eventDate: date, userId, notes: note, details: { loanId, loanNumber: loan.loanNumber } });
			}
		} else {
			// Borrowed objects go back to the lender through Object exit, so their records stay, read only.
			const reasonId = await returnReasonId();
			const now = new Date();
			for (const x of live) {
				await db()
					.update(o)
					.set({
						status: 'exited',
						statusBeforeExit: x.status,
						exitStartedAt: now,
						exitStartedBy: userId,
						exitReasonId: reasonId,
						exitPartyId: loan.partyId,
						exitDate: date,
						exitNote: `Returned to the lender, loan ${loan.loanNumber}.`,
						exitedAt: now,
						exitedBy: userId,
						updatedBy: userId
					})
					.where(eq(o.id, x.objectId));
				await db().insert(schema.procedureEvent).values({ objectId: x.objectId, type: 'loan_return', eventDate: date, userId, notes: note, details: { loanId, loanNumber: loan.loanNumber } });
				await db().insert(schema.procedureEvent).values({ objectId: x.objectId, type: 'exit', eventDate: date, userId, notes: `Returned to the lender, loan ${loan.loanNumber}.` });
				await audit({ userId, table: 'object', recordId: x.objectId, action: 'exit', changes: { status: { before: x.status, after: 'exited' } }, note: `Loan ${loan.loanNumber} returned` });
			}
		}
	}

	await db().update(l).set(patch).where(eq(l.id, loanId));
	await audit({ userId, table: 'loan', recordId: loanId, action: 'status', changes: { status: { before: loan.status, after: to } }, note: [date, note].filter(Boolean).join(': ') });
	return { loan, to, count: live.length };
}

/** Objects already out on another loan out (Out), with that loan's number. */
async function onOtherActive(ids: number[], loanId: number) {
	if (!ids.length) return new Map<number, string>();
	const rows = await db()
		.select({ objectId: lo.objectId, loanNumber: l.loanNumber })
		.from(lo)
		.innerJoin(l, eq(l.id, lo.loanId))
		.where(and(inArray(lo.objectId, ids), eq(lo.active, true), ne(l.id, loanId), eq(l.status, 'active')));
	return new Map(rows.map((r) => [r.objectId, r.loanNumber]));
}

// ---------------------------------------------------------------------------
// Insurance from valuations
// ---------------------------------------------------------------------------

/** The latest active insurance valuation of each object on the loan, added up per currency. */
export async function insuranceFromValuations(loanId: number) {
	const rows = (await db().execute(sql`
		SELECT v.currency, sum(v.amount)::float AS total, count(*)::int AS n
		FROM "loan_object" x
		JOIN LATERAL (
			SELECT amount, currency FROM "valuation"
			WHERE object_id = x.object_id AND active AND type = 'insurance'
			ORDER BY valued_on DESC, id DESC LIMIT 1
		) v ON true
		WHERE x.loan_id = ${loanId} AND x.active
		GROUP BY v.currency ORDER BY total DESC`)) as unknown as { currency: string; total: number; n: number }[];
	const objects = (await activeObjectIds(loanId)).length;
	const valued = rows.reduce((s, r) => s + Number(r.n), 0);
	return { totals: rows.map((r) => ({ currency: r.currency, total: Number(r.total), count: Number(r.n) })), objects, missing: objects - valued };
}

/** Fill the loan's insurance value from the latest valuations of its objects. */
export async function fillInsurance(loanId: number, userId: string) {
	const loan = await loanRow(loanId);
	if (FINISHED.includes(loan.status)) throw new LoanRuleError('This loan is finished, so it is read only.');
	const v = await insuranceFromValuations(loanId);
	if (!v.totals.length) throw new LoanRuleError('None of these objects has an insurance valuation yet. Add one on the Valuations tab of each object, or type the value.');
	if (v.totals.length > 1) throw new LoanRuleError('The valuations are in different currencies, so type the insurance value yourself.');
	const t = v.totals[0];
	await db().update(l).set({ insuranceValue: t.total, insuranceCurrency: t.currency, updatedBy: userId }).where(eq(l.id, loanId));
	await audit({
		userId,
		table: 'loan',
		recordId: loanId,
		action: 'update',
		changes: { insuranceValue: { before: loan.insuranceValue, after: t.total }, insuranceCurrency: { before: loan.insuranceCurrency, after: t.currency } },
		note: 'Filled from valuations'
	});
	return { ...t, missing: v.missing };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export { dueState, type DueState } from '#lib/loans.ts';
import { dueState } from '#lib/loans.ts';

/** Loans in one direction with due soon and overdue flags. */
export async function listLoans(direction: LoanDirection) {
	const { regional, loans } = await getSettings('regional', 'loans');
	const today = todayIn(regional.timeZone);
	const rows = await db()
		.select({
			id: l.id,
			loanNumber: l.loanNumber,
			direction: l.direction,
			status: l.status,
			partyId: l.partyId,
			partyName: schema.party.name,
			purpose: l.purpose,
			venue: l.venue,
			startDate: l.startDate,
			dueDate: l.dueDate,
			insuranceValue: l.insuranceValue,
			insuranceCurrency: l.insuranceCurrency,
			updatedAt: l.updatedAt,
			objects: sql<number>`(SELECT count(*)::int FROM "loan_object" x JOIN "object" ob ON ob.id = x.object_id WHERE x.loan_id = ${l.id} AND x.active AND ob.status <> 'deleted')`
		})
		.from(l)
		.innerJoin(schema.party, eq(schema.party.id, l.partyId))
		.where(eq(l.direction, direction))
		.orderBy(desc(l.id));
	const withDue = rows.map((r) => ({ ...r, due: dueState(r.status, r.dueDate, today, loans.dueSoonDays) }));
	const counts = {
		active: withDue.filter((r) => r.status === 'active').length,
		open: withDue.filter((r) => r.status === 'requested' || r.status === 'agreed').length,
		soon: withDue.filter((r) => r.due === 'soon').length,
		overdue: withDue.filter((r) => r.due === 'overdue').length,
		all: withDue.length
	};
	return { rows: withDue, counts, today, dueSoonDays: loans.dueSoonDays };
}

/** How many loans there are in each direction. */
export async function loanTotals() {
	const rows = (await db().execute(sql`SELECT direction::text AS direction, count(*)::int AS n FROM "loan" GROUP BY direction`)) as unknown as {
		direction: LoanDirection;
		n: number;
	}[];
	return { out: Number(rows.find((r) => r.direction === 'out')?.n ?? 0), in: Number(rows.find((r) => r.direction === 'in')?.n ?? 0) };
}

const prevLoc = alias(schema.location, 'prev_loc');
const curLoc = alias(schema.location, 'cur_loc');
const condL = alias(schema.lookup, 'cond_l');

/** One loan with its contact, objects and documents, or null. */
export async function getLoan(id: number) {
	const [row] = await db()
		.select({ loan: l, party: schema.party })
		.from(l)
		.innerJoin(schema.party, eq(schema.party.id, l.partyId))
		.where(eq(l.id, id));
	if (!row) return null;
	const [objects, history, users] = await Promise.all([
		db()
			.select({
				lineId: lo.id,
				id: o.id,
				objectNumber: o.objectNumber,
				accessionNumber: o.accessionNumber,
				accessionSortKey: o.accessionSortKey,
				title: o.title,
				maker: o.maker,
				dateMade: o.dateMade,
				heightMm: o.heightMm,
				widthMm: o.widthMm,
				depthMm: o.depthMm,
				weightG: o.weightG,
				dimensionsNote: o.dimensionsNote,
				condition: condL.label,
				status: o.status,
				visibility: o.visibility,
				parentId: o.parentId,
				locationName: curLoc.name,
				previousLocationName: prevLoc.name,
				note: lo.note,
				primaryMediaId: sql<number | null>`(SELECT m.id FROM ${schema.media} m WHERE m.object_id = ${o.id} AND m.is_primary AND m.active LIMIT 1)`,
				insurance: sql<{ amount: number; currency: string } | null>`(SELECT json_build_object('amount', v.amount, 'currency', v.currency) FROM ${schema.valuation} v WHERE v.object_id = ${o.id} AND v.active AND v.type = 'insurance' ORDER BY v.valued_on DESC, v.id DESC LIMIT 1)`
			})
			.from(lo)
			.innerJoin(o, eq(o.id, lo.objectId))
			.leftJoin(condL, eq(condL.id, o.conditionId))
			.leftJoin(curLoc, eq(curLoc.id, o.currentLocationId))
			.leftJoin(prevLoc, eq(prevLoc.id, lo.previousLocationId))
			.where(and(eq(lo.loanId, id), eq(lo.active, true), ne(o.status, 'deleted')))
			.orderBy(asc(lo.sortOrder), asc(lo.id)),
		db()
			.select({
				id: schema.auditLog.id,
				at: schema.auditLog.at,
				action: schema.auditLog.action,
				changes: schema.auditLog.changes,
				note: schema.auditLog.note,
				firstName: schema.user.firstName,
				lastName: schema.user.lastName
			})
			.from(schema.auditLog)
			.leftJoin(schema.user, eq(schema.user.id, schema.auditLog.userId))
			.where(and(eq(schema.auditLog.tableName, 'loan'), eq(schema.auditLog.recordId, String(id))))
			.orderBy(desc(schema.auditLog.id))
			.limit(200),
		db()
			.select({ id: schema.user.id, name: schema.user.name })
			.from(schema.user)
			.where(inArray(schema.user.id, [row.loan.createdBy, row.loan.updatedBy].filter((x): x is string => !!x).concat(['-'])))
	]);
	return {
		loan: row.loan,
		party: row.party,
		objects,
		history,
		createdByName: users.find((u) => u.id === row.loan.createdBy)?.name ?? null
	};
}

/** Loans an object has been on, newest first (for the object's Location tab). */
export async function loansForObject(objectId: number) {
	return db()
		.select({
			id: l.id,
			loanNumber: l.loanNumber,
			direction: l.direction,
			status: l.status,
			partyName: schema.party.name,
			purpose: l.purpose,
			startDate: l.startDate,
			dueDate: l.dueDate,
			activeOn: l.activeOn,
			returnedOn: l.returnedOn
		})
		.from(lo)
		.innerJoin(l, eq(l.id, lo.loanId))
		.innerJoin(schema.party, eq(schema.party.id, l.partyId))
		.where(and(eq(lo.objectId, objectId), eq(lo.active, true)))
		.orderBy(desc(l.id));
}

/** The loan holding an object now, for the badge and banner on its record. */
export async function currentLoanFor(objectId: number) {
	const [row] = await db()
		.select({ number: currentLoanNumberSql(o.id) })
		.from(o)
		.where(eq(o.id, objectId));
	if (!row?.number) return null;
	const [loan] = await db()
		.select({ id: l.id, loanNumber: l.loanNumber, direction: l.direction, status: l.status, dueDate: l.dueDate, partyName: schema.party.name, creditLine: l.creditLine })
		.from(l)
		.innerJoin(schema.party, eq(schema.party.id, l.partyId))
		.where(eq(l.loanNumber, row.number));
	return loan ?? null;
}

/** Loans for a contact (the Contacts page). */
export async function loansForParty(partyId: number) {
	return db()
		.select({ id: l.id, loanNumber: l.loanNumber, direction: l.direction, status: l.status, purpose: l.purpose, startDate: l.startDate, dueDate: l.dueDate })
		.from(l)
		.where(eq(l.partyId, partyId))
		.orderBy(desc(l.id));
}

/** Loans due back within the Due soon days, or overdue (for the weekly reminder). */
export async function loansDue() {
	const { regional, loans } = await getSettings('regional', 'loans');
	const today = todayIn(regional.timeZone);
	const where: SQL | undefined = and(eq(l.status, 'active'), sql`${l.dueDate} IS NOT NULL`, sql`${l.dueDate} <= ${today}::date + ${loans.dueSoonDays}::int`);
	const rows = await db()
		.select({ id: l.id, loanNumber: l.loanNumber, direction: l.direction, dueDate: l.dueDate, partyName: schema.party.name, purpose: l.purpose })
		.from(l)
		.innerJoin(schema.party, eq(schema.party.id, l.partyId))
		.where(where)
		.orderBy(asc(l.dueDate));
	return { rows: rows.map((r) => ({ ...r, overdue: r.dueDate! < today })), dueSoonDays: loans.dueSoonDays, today };
}
