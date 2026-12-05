/**
 * Staff roster: duties, roster entries and their repeats, clash checks, the hours report and the
 * email notices queue. Nothing is deleted: entries are cancelled, duties and repeats retired.
 */
import { and, asc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import {
	addDays,
	canManageRoster,
	clashes,
	frequencyLabel,
	hoursBetween,
	isDay,
	isTime,
	longDay,
	minutesOf,
	seriesDays,
	unavailableIntervals,
	zoned,
	zonedToUtc,
	type Frequency,
	type Interval
} from '#lib/roster.ts';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { getSettings } from './settings';

const e = schema.rosterEntry;
const u = schema.user;

/** Thrown when a roster change breaks a rule; routes show its message to the person. */
export class RosterError extends Error {}

export interface Viewer {
	id: string;
	role: string;
	canManageRoster: boolean;
}

// ---------------------------------------------------------------------------
// Duties
// ---------------------------------------------------------------------------

/** Roster duties by name; retired ones only when asked. */
export async function listDuties(includeRetired = false) {
	const rows = await db().select().from(schema.rosterDuty).orderBy(asc(schema.rosterDuty.name));
	return includeRetired ? rows : rows.filter((d) => d.active);
}

/** Add a roster duty. Names must be unique. */
export async function addDuty(name: string, actorId: string) {
	const clean = name.trim().slice(0, 80);
	if (!clean) throw new RosterError('Enter a name for the duty.');
	const all = await listDuties(true);
	if (all.some((d) => d.name.toLowerCase() === clean.toLowerCase())) throw new RosterError(`There is already a duty called ${clean}.`);
	const [row] = await db().insert(schema.rosterDuty).values({ name: clean }).returning();
	await audit({ userId: actorId, table: 'roster_duty', recordId: row.id, action: 'create', changes: diff(null, { name: clean }) });
	return row;
}

/** Rename, retire or restore a roster duty. */
export async function updateDuty(id: number, patch: { name?: string; active?: boolean }, actorId: string) {
	const [before] = await db().select().from(schema.rosterDuty).where(eq(schema.rosterDuty.id, id));
	if (!before) throw new RosterError('Duty not found.');
	const next = { name: patch.name?.trim().slice(0, 80) || before.name, active: patch.active ?? before.active };
	if (next.name !== before.name) {
		const all = await listDuties(true);
		if (all.some((d) => d.id !== id && d.name.toLowerCase() === next.name.toLowerCase())) throw new RosterError(`There is already a duty called ${next.name}.`);
	}
	const changes = diff({ name: before.name, active: before.active }, next);
	if (!Object.keys(changes).length) return before;
	await db().update(schema.rosterDuty).set(next).where(eq(schema.rosterDuty.id, id));
	await audit({ userId: actorId, table: 'roster_duty', recordId: id, action: next.active === before.active ? 'update' : next.active ? 'restore' : 'retire', changes });
	return { ...before, ...next };
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

/** Everyone who can be rostered: active users of every role, without contact details. */
export async function rosterPeople() {
	return db()
		.select({ id: u.id, firstName: u.firstName, lastName: u.lastName, image: u.image, jobRole: u.jobRole, role: u.role })
		.from(u)
		.where(eq(u.active, true))
		.orderBy(asc(u.firstName), asc(u.lastName));
}

/** Active people who manage the roster (Admins and anyone with the Manage Roster tick). */
export async function rosterManagers() {
	const rows = await db()
		.select({ id: u.id, firstName: u.firstName, email: u.email, role: u.role, canManageRoster: u.canManageRoster })
		.from(u)
		.where(eq(u.active, true));
	return rows.filter(canManageRoster);
}

// ---------------------------------------------------------------------------
// Reading the roster
// ---------------------------------------------------------------------------

export type Show = 'everyone' | 'mine' | 'with-me';

export interface RangeFilters {
	show: Show;
	dutyId: number | null;
	/** Roster managers only. */
	personId: string | null;
}

export interface CalendarEntry {
	id: number;
	userId: string;
	personName: string;
	image: string | null;
	dutyId: number;
	dutyName: string;
	day: string;
	start: string;
	end: string;
	startsAt: string;
	endsAt: string;
	note: string | null;
	seriesId: number | null;
	repeatLabel: string | null;
	mine: boolean;
	unavailable: boolean;
	doubleBooked: boolean;
}

export interface CalendarBlock {
	id: number;
	userId: string;
	personName: string;
	day: string;
	start: string;
	end: string;
	allDay: boolean;
	reason: string | null;
}

async function unavailabilityRows(userIds: string[] | null) {
	const where = userIds ? and(eq(schema.unavailability.active, true), inArray(schema.unavailability.userId, userIds.length ? userIds : ['-'])) : eq(schema.unavailability.active, true);
	return db().select().from(schema.unavailability).where(where);
}

/** Scheduled entries overlapping a period, with names and duties. */
async function entriesBetween(lo: Date, hi: Date, userIds?: string[]) {
	const conds = [eq(e.status, 'scheduled'), lt(e.startsAt, hi), gt(e.endsAt, lo)];
	if (userIds) conds.push(inArray(e.userId, userIds.length ? userIds : ['-']));
	return db()
		.select({
			id: e.id,
			userId: e.userId,
			dutyId: e.dutyId,
			startsAt: e.startsAt,
			endsAt: e.endsAt,
			day: e.day,
			note: e.note,
			seriesId: e.seriesId,
			firstName: u.firstName,
			lastName: u.lastName,
			image: u.image,
			dutyName: schema.rosterDuty.name,
			frequency: schema.rosterSeries.frequency,
			seriesStartsOn: schema.rosterSeries.startsOn
		})
		.from(e)
		.innerJoin(u, eq(u.id, e.userId))
		.innerJoin(schema.rosterDuty, eq(schema.rosterDuty.id, e.dutyId))
		.leftJoin(schema.rosterSeries, eq(schema.rosterSeries.id, e.seriesId))
		.where(and(...conds))
		.orderBy(asc(e.startsAt), asc(u.firstName));
}

/**
 * Everything a calendar view needs for the local days from to to: entries (filtered), and the
 * unavailable time the viewer may see (managers see everyone's, others only their own).
 */
export async function loadRange(from: string, to: string, filters: RangeFilters, viewer: Viewer) {
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	const lo = zonedToUtc(from, '00:00', tz);
	const hi = zonedToUtc(addDays(to, 1), '00:00', tz);
	const manager = canManageRoster(viewer);
	const rows = await entriesBetween(lo, hi);

	// Clash flags look at everyone's unavailable time and other duties, whoever is viewing.
	const ids = [...new Set(rows.map((r) => r.userId))];
	const unav = await unavailabilityRows(ids);
	const byUser = new Map<string, Interval[]>();
	for (const r of unav) {
		const list = byUser.get(r.userId) ?? [];
		list.push(...unavailableIntervals(r, from, to, tz));
		byUser.set(r.userId, list);
	}

	let shown = rows;
	if (filters.show === 'mine') shown = rows.filter((r) => r.userId === viewer.id);
	if (filters.show === 'with-me') {
		const mine = rows.filter((r) => r.userId === viewer.id);
		shown = rows.filter(
			(r) => r.userId === viewer.id || mine.some((m) => m.dutyId === r.dutyId && m.startsAt < r.endsAt && r.startsAt < m.endsAt)
		);
	}
	if (filters.dutyId) shown = shown.filter((r) => r.dutyId === filters.dutyId);
	if (manager && filters.personId) shown = shown.filter((r) => r.userId === filters.personId);

	const entries: CalendarEntry[] = shown.map((r) => {
		const c = clashes({ id: r.id, userId: r.userId, startsAt: r.startsAt, endsAt: r.endsAt }, byUser.get(r.userId) ?? [], rows);
		return {
			id: r.id,
			userId: r.userId,
			personName: `${r.firstName} ${r.lastName}`,
			image: r.image,
			dutyId: r.dutyId,
			dutyName: r.dutyName,
			day: r.day,
			start: zoned(r.startsAt, tz).time,
			end: zoned(r.endsAt, tz).time,
			startsAt: r.startsAt.toISOString(),
			endsAt: r.endsAt.toISOString(),
			note: r.note,
			seriesId: r.seriesId,
			repeatLabel: r.frequency && r.seriesStartsOn ? frequencyLabel(r.frequency, r.seriesStartsOn) : null,
			mine: r.userId === viewer.id,
			unavailable: c.unavailable,
			doubleBooked: c.doubleBooked
		};
	});

	// Unavailable blocks: managers see everyone's (or the chosen person's), others their own.
	const blockUsers = manager ? (filters.personId ? [filters.personId] : null) : [viewer.id];
	const blockRows = await unavailabilityRows(blockUsers);
	const names = new Map((await rosterPeople()).map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
	const blocks: CalendarBlock[] = [];
	for (const r of blockRows) {
		if (!names.has(r.userId)) continue; // inactive people
		for (const iv of unavailableIntervals(r, from, to, tz)) {
			// Split blocks that run over several days into one per day.
			let s = iv.start;
			while (s < iv.end) {
				const zs = zoned(s, tz);
				const nextMidnight = zonedToUtc(addDays(zs.day, 1), '00:00', tz);
				const end = iv.end < nextMidnight ? iv.end : nextMidnight;
				const ze = zoned(end, tz);
				if (zs.day >= from && zs.day <= to) {
					const allDay = zs.minutes === 0 && end.getTime() === nextMidnight.getTime();
					blocks.push({ id: r.id, userId: r.userId, personName: names.get(r.userId)!, day: zs.day, start: zs.time, end: end.getTime() === nextMidnight.getTime() ? '24:00' : ze.time, allDay, reason: r.reason });
				}
				s = end;
			}
		}
	}
	return { entries, blocks, timeZone: tz };
}

// ---------------------------------------------------------------------------
// Changing the roster
// ---------------------------------------------------------------------------

export interface EntryInput {
	userId: string;
	dutyId: number;
	day: string;
	start: string;
	end: string;
	note: string | null;
	repeat: 'none' | Frequency;
	/** Last day a repeat may fall on, or null for no end. */
	until: string | null;
}

/** Read a roster entry form into an EntryInput (repeat, until date, times, person and duty). */
export function parseEntryForm(form: FormData): EntryInput {
	const repeat = String(form.get('repeat') ?? 'none');
	const until = String(form.get('until') ?? '').trim();
	const input: EntryInput = {
		userId: String(form.get('userId') ?? ''),
		dutyId: Number(form.get('dutyId')),
		day: String(form.get('day') ?? ''),
		start: String(form.get('start') ?? ''),
		end: String(form.get('end') ?? ''),
		note: String(form.get('note') ?? '').trim().slice(0, 500) || null,
		repeat: repeat === 'weekly' || repeat === 'fortnightly' || repeat === 'monthly' ? repeat : 'none',
		until: until || null
	};
	if (!input.userId) throw new RosterError('Choose a person.');
	if (!Number.isInteger(input.dutyId) || input.dutyId <= 0) throw new RosterError('Choose a duty.');
	if (!isDay(input.day)) throw new RosterError('Enter a date.');
	if (!isTime(input.start) || !isTime(input.end)) throw new RosterError('Enter start and end times.');
	if (minutesOf(input.end) <= minutesOf(input.start)) throw new RosterError('The end time must be after the start time.');
	if (input.until && (!isDay(input.until) || input.until < input.day)) throw new RosterError('Repeat until must be a date on or after the first date.');
	return input;
}

async function assertPersonAndDuty(userId: string, dutyId: number) {
	const [p] = await db().select({ id: u.id, active: u.active, firstName: u.firstName, lastName: u.lastName }).from(u).where(eq(u.id, userId));
	if (!p || !p.active) throw new RosterError('That person is not an active user.');
	const [d] = await db().select().from(schema.rosterDuty).where(eq(schema.rosterDuty.id, dutyId));
	if (!d || !d.active) throw new RosterError('That duty is not on the Duties list.');
	return { person: p, duty: d };
}

export interface Clash {
	day: string;
	unavailable: boolean;
	doubleBooked: boolean;
}

/** Days on which putting a person on duty clashes with their unavailable time or another duty. */
export async function findClashes(userId: string, slots: { day: string; startsAt: Date; endsAt: Date }[], ignoreEntryIds: number[] = []): Promise<Clash[]> {
	if (!slots.length) return [];
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	const from = slots[0].day;
	const to = slots[slots.length - 1].day;
	const unav = (await unavailabilityRows([userId])).flatMap((r) => unavailableIntervals(r, from, to, tz));
	const others = (await entriesBetween(slots[0].startsAt, slots[slots.length - 1].endsAt, [userId])).filter((o) => !ignoreEntryIds.includes(o.id));
	const out: Clash[] = [];
	for (const s of slots) {
		const c = clashes({ userId, startsAt: s.startsAt, endsAt: s.endsAt }, unav, others.map((o) => ({ id: o.id, userId: o.userId, startsAt: o.startsAt, endsAt: o.endsAt })));
		if (c.unavailable || c.doubleBooked) out.push({ day: s.day, ...c });
	}
	return out;
}

/** Thrown when a roster entry clashes with unavailability or another duty, so the page can ask "save anyway?". */
export class ClashWarning extends Error {
	constructor(public clashes: Clash[]) {
		super('clash');
	}
}

function slotFor(day: string, start: string, end: string, tz: string) {
	return { day, startsAt: zonedToUtc(day, start, tz), endsAt: zonedToUtc(day, end, tz) };
}

function whenText(day: string, start: string, end: string) {
	return `${longDay(day)}, ${start} to ${end}`;
}

/**
 * Add an entry, or a repeat and its entries up to the weeks ahead in Settings, Roster. Throws a
 * ClashWarning when the person is unavailable or already on duty, unless confirmed.
 */
export async function createEntry(input: EntryInput, actor: Viewer, confirmed: boolean) {
	const { person, duty } = await assertPersonAndDuty(input.userId, input.dutyId);
	const { regional, roster } = await getSettings('regional', 'roster');
	const tz = regional.timeZone;
	const today = zoned(new Date(), tz).day;
	const horizon = addDays(today, roster.weeksAhead * 7);
	const days = input.repeat === 'none' ? [input.day] : seriesDays({ frequency: input.repeat, startsOn: input.day, endsOn: input.until }, input.day, input.day > horizon ? input.day : horizon);
	if (!days.length) throw new RosterError('That repeat falls on no days.');
	const slots = days.map((d) => slotFor(d, input.start, input.end, tz));
	if (!confirmed) {
		const found = await findClashes(input.userId, slots);
		if (found.length) throw new ClashWarning(found);
	}
	return db().transaction(async (tx) => {
		let seriesId: number | null = null;
		if (input.repeat !== 'none') {
			const [s] = await tx
				.insert(schema.rosterSeries)
				.values({
					userId: input.userId,
					dutyId: input.dutyId,
					frequency: input.repeat,
					startTime: input.start,
					endTime: input.end,
					startsOn: input.day,
					endsOn: input.until,
					createdTo: days[days.length - 1] > horizon ? days[days.length - 1] : horizon,
					note: input.note,
					createdBy: actor.id,
					updatedBy: actor.id
				})
				.returning({ id: schema.rosterSeries.id });
			seriesId = s.id;
		}
		const rows = await tx
			.insert(e)
			.values(slots.map((s) => ({ userId: input.userId, dutyId: input.dutyId, startsAt: s.startsAt, endsAt: s.endsAt, day: s.day, note: input.note, seriesId, createdBy: actor.id, updatedBy: actor.id })))
			.returning({ id: e.id });
		const summary = input.repeat === 'none' ? whenText(input.day, input.start, input.end) : `${frequencyLabel(input.repeat, input.day)} from ${longDay(input.day)}${input.until ? ` until ${longDay(input.until)}` : ''}, ${input.start} to ${input.end}`;
		await audit(
			{ userId: actor.id, table: seriesId ? 'roster_series' : 'roster_entry', recordId: seriesId ?? rows[0].id, action: 'create', note: `${person.firstName} ${person.lastName}: ${duty.name}, ${summary}` },
			tx
		);
		if (input.userId !== actor.id) await queueNotice(input.userId, 'entry', `You are on ${duty.name}: ${summary}.`, '/admin/roster?show=mine', tx);
		return { count: rows.length, firstId: rows[0].id, seriesId };
	});
}

async function getEntry(id: number) {
	const [row] = await db().select().from(e).where(eq(e.id, id));
	if (!row) throw new RosterError('Roster entry not found.');
	return row;
}

export type Scope = 'one' | 'following';

/**
 * Change an entry. With scope "following" the change also applies to every later entry of its
 * repeat, and the repeat itself (person, duty, times, note and until date; not the pattern).
 */
export async function updateEntry(id: number, input: EntryInput, scope: Scope, actor: Viewer, confirmed: boolean) {
	const before = await getEntry(id);
	if (before.status !== 'scheduled') throw new RosterError('This entry was cancelled.');
	const { person, duty } = await assertPersonAndDuty(input.userId, input.dutyId);
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	const series = scope === 'following' && before.seriesId ? (await db().select().from(schema.rosterSeries).where(eq(schema.rosterSeries.id, before.seriesId)))[0] : null;

	// Which entries change, and their new times. A repeat's later entries keep their own days.
	let targets: { id: number; day: string }[] = [{ id, day: input.day }];
	if (series) {
		const later = await db()
			.select({ id: e.id, day: e.day })
			.from(e)
			.where(and(eq(e.seriesId, series.id), eq(e.status, 'scheduled'), gte(e.day, before.day)))
			.orderBy(asc(e.day));
		targets = later.map((r) => ({ id: r.id, day: r.id === id ? input.day : r.day }));
	}
	const keep = series && input.until ? targets.filter((t) => t.day <= input.until!) : targets;
	const drop = targets.filter((t) => !keep.includes(t));
	const slots = keep.map((t) => ({ ...slotFor(t.day, input.start, input.end, tz), id: t.id }));
	if (!confirmed) {
		const found = await findClashes(input.userId, [...slots].sort((a, b) => a.day.localeCompare(b.day)), keep.map((t) => t.id));
		if (found.length) throw new ClashWarning(found);
	}
	const b = zoned(before.startsAt, tz);
	const beforeText = `${longDay(before.day)}, ${b.time} to ${zoned(before.endsAt, tz).time}`;
	await db().transaction(async (tx) => {
		for (const s of slots) {
			await tx
				.update(e)
				.set({ userId: input.userId, dutyId: input.dutyId, startsAt: s.startsAt, endsAt: s.endsAt, day: s.day, note: input.note, updatedBy: actor.id, remindedAt: null })
				.where(eq(e.id, s.id));
		}
		if (drop.length) await tx.update(e).set({ status: 'cancelled', updatedBy: actor.id }).where(inArray(e.id, drop.map((d) => d.id)));
		if (series) {
			// When the until date moves later, entries past the old end are created by the next extend.
			const oldEnd = series.endsOn;
			const createdTo = oldEnd && (!input.until || input.until > oldEnd) && series.createdTo > oldEnd ? oldEnd : series.createdTo;
			await tx
				.update(schema.rosterSeries)
				.set({ userId: input.userId, dutyId: input.dutyId, startTime: input.start, endTime: input.end, note: input.note, endsOn: input.until, createdTo, updatedBy: actor.id })
				.where(eq(schema.rosterSeries.id, series.id));
		}
		await audit(
			{
				userId: actor.id,
				table: 'roster_entry',
				recordId: id,
				action: 'update',
				note: `${scope === 'following' && series ? `${slots.length} entries from ${before.day}` : 'One entry'}: ${person.firstName} ${person.lastName}, ${duty.name}, ${input.start} to ${input.end}`,
				changes: diff(
					{ userId: before.userId, dutyId: before.dutyId, day: before.day, start: b.time, end: zoned(before.endsAt, tz).time, note: before.note },
					{ userId: input.userId, dutyId: input.dutyId, day: input.day, start: input.start, end: input.end, note: input.note }
				)
			},
			tx
		);
		const label = series ? `${duty.name} from ${longDay(input.day)} onwards, ${input.start} to ${input.end}` : `${duty.name}, ${whenText(input.day, input.start, input.end)}`;
		if (before.userId !== input.userId) {
			if (before.userId !== actor.id) await queueNotice(before.userId, 'entry', `You are no longer on duty: ${beforeText}${series ? ' and the repeats after it' : ''}.`, '/admin/roster?show=mine', tx);
			if (input.userId !== actor.id) await queueNotice(input.userId, 'entry', `You are on ${label}.`, '/admin/roster?show=mine', tx);
		} else if (input.userId !== actor.id) {
			await queueNotice(input.userId, 'entry', `Your duty changed: ${label} (was ${beforeText}).`, '/admin/roster?show=mine', tx);
		}
	});
	await extendSeries();
	return { count: slots.length };
}

/** Cancel an entry, or it and every later entry of its repeat (the repeat then ends the day before). */
export async function cancelEntry(id: number, scope: Scope, actor: Viewer) {
	const before = await getEntry(id);
	if (before.status !== 'scheduled') throw new RosterError('This entry is already cancelled.');
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	const [duty] = await db().select().from(schema.rosterDuty).where(eq(schema.rosterDuty.id, before.dutyId));
	const following = scope === 'following' && before.seriesId;
	await db().transaction(async (tx) => {
		let n = 1;
		if (following) {
			const rows = await tx
				.update(e)
				.set({ status: 'cancelled', updatedBy: actor.id })
				.where(and(eq(e.seriesId, before.seriesId!), eq(e.status, 'scheduled'), gte(e.day, before.day)))
				.returning({ id: e.id });
			n = rows.length;
			const endsOn = addDays(before.day, -1);
			const [s] = await tx.select().from(schema.rosterSeries).where(eq(schema.rosterSeries.id, before.seriesId!));
			await tx
				.update(schema.rosterSeries)
				.set({ endsOn, active: endsOn >= s.startsOn, updatedBy: actor.id })
				.where(eq(schema.rosterSeries.id, before.seriesId!));
		} else {
			await tx.update(e).set({ status: 'cancelled', updatedBy: actor.id }).where(eq(e.id, id));
		}
		await audit({ userId: actor.id, table: 'roster_entry', recordId: id, action: 'cancel', note: following ? `${n} entries from ${before.day} and the repeat` : `One entry on ${before.day}` }, tx);
		if (before.userId !== actor.id) {
			const when = `${longDay(before.day)}, ${zoned(before.startsAt, tz).time} to ${zoned(before.endsAt, tz).time}`;
			await queueNotice(before.userId, 'entry', `Cancelled: ${duty?.name ?? 'duty'}, ${when}${following ? ' and the repeats after it' : ''}.`, '/admin/roster?show=mine', tx);
		}
	});
}

/** Create entries for repeats up to the weeks ahead in Settings, Roster. Safe to run often. */
export async function extendSeries(now = new Date()) {
	const { regional, roster } = await getSettings('regional', 'roster');
	const tz = regional.timeZone;
	const horizon = addDays(zoned(now, tz).day, roster.weeksAhead * 7);
	const due = await db()
		.select()
		.from(schema.rosterSeries)
		.where(
			and(
				eq(schema.rosterSeries.active, true),
				lt(schema.rosterSeries.createdTo, horizon),
				or(isNull(schema.rosterSeries.endsOn), lt(schema.rosterSeries.createdTo, schema.rosterSeries.endsOn))
			)
		);
	let made = 0;
	for (const s of due) {
		const from = addDays(s.createdTo, 1);
		const days = seriesDays({ frequency: s.frequency, startsOn: s.startsOn, endsOn: s.endsOn }, from, horizon);
		await db().transaction(async (tx) => {
			if (days.length) {
				const rows = await tx
					.insert(e)
					.values(days.map((d) => ({ ...slotFor(d, s.startTime, s.endTime, tz), userId: s.userId, dutyId: s.dutyId, note: s.note, seriesId: s.id, createdBy: s.createdBy, updatedBy: s.updatedBy })))
					.onConflictDoNothing()
					.returning({ id: e.id });
				made += rows.length;
			}
			await tx.update(schema.rosterSeries).set({ createdTo: horizon }).where(eq(schema.rosterSeries.id, s.id));
		});
	}
	return made;
}

// ---------------------------------------------------------------------------
// Hours report
// ---------------------------------------------------------------------------

/** Hours per person and duty for scheduled entries on the local days from to to. */
export async function hoursReport(from: string, to: string) {
	const rows = await db()
		.select({ userId: e.userId, firstName: u.firstName, lastName: u.lastName, jobRole: u.jobRole, duty: schema.rosterDuty.name, startsAt: e.startsAt, endsAt: e.endsAt })
		.from(e)
		.innerJoin(u, eq(u.id, e.userId))
		.innerJoin(schema.rosterDuty, eq(schema.rosterDuty.id, e.dutyId))
		.where(and(eq(e.status, 'scheduled'), gte(e.day, from), lte(e.day, to)))
		.orderBy(asc(u.firstName), asc(u.lastName), asc(schema.rosterDuty.name));
	const map = new Map<string, { person: string; jobRole: string; duty: string; count: number; hours: number }>();
	for (const r of rows) {
		const key = `${r.userId}|${r.duty}`;
		const row = map.get(key) ?? { person: `${r.firstName} ${r.lastName}`, jobRole: r.jobRole ?? '', duty: r.duty, count: 0, hours: 0 };
		row.count++;
		row.hours = Math.round((row.hours + hoursBetween(r.startsAt, r.endsAt)) * 100) / 100;
		map.set(key, row);
	}
	return [...map.values()];
}

// ---------------------------------------------------------------------------
// Email notices
// ---------------------------------------------------------------------------

type Exec = Pick<ReturnType<typeof db>, 'insert' | 'select'>;

/** Queue an email notice for a person, unless they chose Off. */
export async function queueNotice(userId: string, kind: 'entry' | 'message', text: string, link: string | null, exec: Exec = db()) {
	const [p] = await exec.select({ notify: u.rosterNotify, active: u.active }).from(u).where(eq(u.id, userId));
	if (!p || !p.active) return;
	const { roster } = await getSettings('roster');
	if ((p.notify ?? roster.defaultNotify) === 'off') return;
	await exec.insert(schema.rosterNotice).values({ userId, kind, text, link });
}

/** Entries to remind people about: scheduled, starting on a local day, not yet reminded. */
export async function entriesOnDay(day: string) {
	return db()
		.select({ id: e.id, userId: e.userId, startsAt: e.startsAt, endsAt: e.endsAt, note: e.note, duty: schema.rosterDuty.name })
		.from(e)
		.innerJoin(schema.rosterDuty, eq(schema.rosterDuty.id, e.dutyId))
		.where(and(eq(e.status, 'scheduled'), eq(e.day, day), sql`${e.remindedAt} is null`))
		.orderBy(asc(e.startsAt));
}

