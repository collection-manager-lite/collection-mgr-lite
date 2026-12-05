/**
 * Unavailable time: once (from a date and time to a date and time, or whole days) or weekly on
 * chosen weekdays. Everyone keeps their own; roster managers can keep anyone's. Retired, never
 * deleted. The reason is seen only by the person and roster managers.
 */
import { and, asc, desc, eq } from 'drizzle-orm';
import { addDays, canManageRoster, isDay, isTime, minutesOf, zoned, zonedToUtc } from '#lib/roster.ts';
import { audit } from './audit';
import { db, schema } from './db';
import { RosterError, type Viewer } from './roster';
import { getSettings } from './settings';

const t = schema.unavailability;

export interface UnavailableInput {
	userId: string;
	repeat: 'none' | 'weekly';
	allDay: boolean;
	/** Once: first and last day; weekly: from and (optional) until. */
	fromDay: string;
	toDay: string | null;
	start: string | null;
	end: string | null;
	weekdays: number[];
	reason: string | null;
}

/** Read an unavailable time form. Only roster managers may enter time for someone else. */
export function parseUnavailableForm(form: FormData, viewer: Viewer): UnavailableInput {
	const repeat = form.get('repeat') === 'weekly' ? 'weekly' : 'none';
	const allDay = form.get('allDay') === 'on';
	const requested = String(form.get('userId') ?? '') || viewer.id;
	const input: UnavailableInput = {
		userId: canManageRoster(viewer) ? requested : viewer.id,
		repeat,
		allDay,
		fromDay: String(form.get('fromDay') ?? ''),
		toDay: String(form.get('toDay') ?? '').trim() || null,
		start: allDay ? null : String(form.get('start') ?? ''),
		end: allDay ? null : String(form.get('end') ?? ''),
		weekdays: form
			.getAll('weekdays')
			.map(Number)
			.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
		reason: String(form.get('reason') ?? '').trim().slice(0, 300) || null
	};
	if (!isDay(input.fromDay)) throw new RosterError(repeat === 'weekly' ? 'Enter the date it starts from.' : 'Enter the first day.');
	if (input.toDay && (!isDay(input.toDay) || input.toDay < input.fromDay)) throw new RosterError('The last day must be on or after the first day.');
	if (!allDay) {
		if (!isTime(input.start) || !isTime(input.end)) throw new RosterError('Enter the times, or tick All day.');
		if (repeat === 'weekly' || !input.toDay || input.toDay === input.fromDay) {
			if (minutesOf(input.end!) <= minutesOf(input.start!)) throw new RosterError('The end time must be after the start time.');
		}
	}
	if (repeat === 'weekly' && !input.weekdays.length) throw new RosterError('Tick at least one day of the week.');
	return input;
}

async function toRow(input: UnavailableInput) {
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	if (input.repeat === 'none') {
		const last = input.toDay ?? input.fromDay;
		const startsAt = input.allDay ? zonedToUtc(input.fromDay, '00:00', tz) : zonedToUtc(input.fromDay, input.start!, tz);
		const endsAt = input.allDay ? zonedToUtc(addDays(last, 1), '00:00', tz) : zonedToUtc(last, input.end!, tz);
		if (endsAt <= startsAt) throw new RosterError('The end must be after the start.');
		return { repeat: 'none' as const, startsAt, endsAt, weekdays: null, startTime: null, endTime: null, startsOn: null, endsOn: null };
	}
	return {
		repeat: 'weekly' as const,
		startsAt: null,
		endsAt: null,
		weekdays: [...new Set(input.weekdays)].sort(),
		startTime: input.allDay ? null : input.start,
		endTime: input.allDay ? null : input.end,
		startsOn: input.fromDay,
		endsOn: input.toDay
	};
}

async function assertPerson(userId: string) {
	const [p] = await db().select({ active: schema.user.active }).from(schema.user).where(eq(schema.user.id, userId));
	if (!p?.active) throw new RosterError('That person is not an active user.');
}

/** Record unavailable time for a person. */
export async function addUnavailable(input: UnavailableInput, actor: Viewer) {
	await assertPerson(input.userId);
	const row = await toRow(input);
	const [r] = await db()
		.insert(t)
		.values({ ...row, userId: input.userId, reason: input.reason, createdBy: actor.id, updatedBy: actor.id })
		.returning({ id: t.id });
	await audit({ userId: actor.id, table: 'unavailability', recordId: r.id, action: 'create', note: input.userId === actor.id ? 'Own unavailable time' : `For user ${input.userId}` });
	return r.id;
}

async function getOwned(id: number, viewer: Viewer) {
	const [row] = await db().select().from(t).where(eq(t.id, id));
	if (!row || !row.active) throw new RosterError('That unavailable time was not found.');
	if (row.userId !== viewer.id && !canManageRoster(viewer)) throw new RosterError('You can change only your own unavailable time.');
	return row;
}

/** Change unavailable time. People change their own; roster managers change anyone's. */
export async function updateUnavailable(id: number, input: UnavailableInput, actor: Viewer) {
	const before = await getOwned(id, actor);
	await assertPerson(input.userId);
	const row = await toRow(input);
	await db().update(t).set({ ...row, userId: input.userId, reason: input.reason, updatedBy: actor.id }).where(eq(t.id, id));
	await audit({ userId: actor.id, table: 'unavailability', recordId: id, action: 'update', note: before.userId === input.userId ? null : `Moved from user ${before.userId}` });
}

/** Retire unavailable time (logical delete). */
export async function retireUnavailable(id: number, actor: Viewer) {
	await getOwned(id, actor);
	await db().update(t).set({ active: false, updatedBy: actor.id }).where(eq(t.id, id));
	await audit({ userId: actor.id, table: 'unavailability', recordId: id, action: 'retire' });
}

/** The list on the Unavailable page: the viewer's own, or (managers) everyone's or one person's. */
export async function listUnavailable(viewer: Viewer, personId: string | null, includePast: boolean) {
	const { regional } = await getSettings('regional');
	const tz = regional.timeZone;
	const manager = canManageRoster(viewer);
	const who = manager ? personId : viewer.id;
	const rows = await db()
		.select({ row: t, firstName: schema.user.firstName, lastName: schema.user.lastName })
		.from(t)
		.innerJoin(schema.user, eq(schema.user.id, t.userId))
		.where(and(eq(t.active, true), eq(schema.user.active, true), who ? eq(t.userId, who) : undefined))
		.orderBy(asc(schema.user.firstName), desc(t.id));
	const now = new Date();
	const today = zoned(now, tz).day;
	return rows
		.map(({ row, firstName, lastName }) => {
			const once = row.repeat === 'none';
			const s = once && row.startsAt ? zoned(row.startsAt, tz) : null;
			const en = once && row.endsAt ? zoned(row.endsAt, tz) : null;
			const allDay = once ? s?.time === '00:00' && en?.time === '00:00' : !row.startTime;
			const past = once ? !!row.endsAt && row.endsAt < now : !!row.endsOn && row.endsOn < today;
			return {
				id: row.id,
				userId: row.userId,
				personName: `${firstName} ${lastName}`,
				repeat: row.repeat,
				allDay,
				fromDay: once ? s!.day : row.startsOn!,
				// For whole days the stored end is midnight after the last day.
				toDay: once ? (allDay ? addDays(en!.day, -1) : en!.day) : row.endsOn,
				start: once ? (allDay ? null : s!.time) : row.startTime,
				end: once ? (allDay ? null : en!.time) : row.endTime,
				weekdays: row.weekdays ?? [],
				reason: row.reason,
				past
			};
		})
		.filter((r) => includePast || !r.past);
}
