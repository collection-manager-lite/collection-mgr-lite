/**
 * Staff roster helpers shared by the server and the browser (pure functions, unit tested).
 *
 * Days are 'YYYY-MM-DD' strings and times 'HH:MM' strings in the Regional time zone; instants
 * are Date objects. Day arithmetic is done on UTC dates so it never depends on the server's or
 * the browser's own time zone.
 */

export type RosterView = 'month' | 'week' | 'day' | 'agenda';
export type Frequency = 'weekly' | 'fortnightly' | 'monthly';
export type RoleName = 'admin' | 'user' | 'staff';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** True for a real calendar day written YYYY-MM-DD. */
export function isDay(s: unknown): s is string {
	if (typeof s !== 'string' || !DAY_RE.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** True for a time written HH:MM (24 hour). */
export function isTime(s: unknown): s is string {
	return typeof s === 'string' && TIME_RE.test(s);
}

/** The role name shown to people. */
export function roleLabel(role: string): string {
	return role === 'admin' ? 'Admin' : role === 'staff' ? 'Staff' : 'User';
}

/** Admins always manage the roster; anyone else only with the Manage Roster tick. */
export function canManageRoster(user: { role: string; canManageRoster?: boolean | null } | null | undefined): boolean {
	return !!user && (user.role === 'admin' || !!user.canManageRoster);
}

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The day `n` days after `day` (negative goes back), in YYYY-MM-DD. */
export function addDays(day: string, n: number): string {
	const d = utc(day);
	d.setUTCDate(d.getUTCDate() + n);
	return iso(d);
}

/** The same day of the month `n` months later, clamped to the month's last day. */
export function addMonths(day: string, n: number): string {
	const d = utc(day);
	const want = d.getUTCDate();
	d.setUTCDate(1);
	d.setUTCMonth(d.getUTCMonth() + n);
	const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
	d.setUTCDate(Math.min(want, last));
	return iso(d);
}

/** 0 Sunday to 6 Saturday. */
export function weekdayOf(day: string): number {
	return utc(day).getUTCDay();
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
	return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

/** The first day of the week holding `day`, with weeks starting on weekStart (0 Sunday, 1 Monday, 6 Saturday). */
export function startOfWeek(day: string, weekStart: number): string {
	return addDays(day, -((weekdayOf(day) - weekStart + 7) % 7));
}

/** Every day from `from` to `to`, both included. */
export function eachDay(from: string, to: string): string[] {
	const out: string[] = [];
	for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
	return out;
}

/** Which week of its month a day falls in: 1 for days 1 to 7, 2 for 8 to 14 and so on. */
export function weekOfMonth(day: string): number {
	return Math.ceil(Number(day.slice(8, 10)) / 7);
}

// ---------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------

const partsCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
	let f = partsCache.get(tz);
	if (!f) {
		f = new Intl.DateTimeFormat('en-CA', {
			timeZone: tz,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23'
		});
		partsCache.set(tz, f);
	}
	return f;
}

/** The local day, time and minutes past midnight of an instant in a time zone. */
export function zoned(at: Date, tz: string): { day: string; time: string; minutes: number } {
	const p = Object.fromEntries(fmt(tz).formatToParts(at).map((x) => [x.type, x.value]));
	const hour = p.hour === '24' ? '00' : p.hour;
	return { day: `${p.year}-${p.month}-${p.day}`, time: `${hour}:${p.minute}`, minutes: Number(hour) * 60 + Number(p.minute) };
}

function offsetMs(at: Date, tz: string): number {
	const p = Object.fromEntries(fmt(tz).formatToParts(at).map((x) => [x.type, x.value]));
	const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour === '24' ? 0 : p.hour), Number(p.minute), Number(p.second));
	return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * The instant a local day and time happen in a time zone. A time that does not exist (skipped
 * when clocks go forward) moves forward by the gap; a time that happens twice takes the first.
 */
export function zonedToUtc(day: string, time: string, tz: string): Date {
	const [h, m] = time.split(':').map(Number);
	const guess = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h, m);
	const o1 = offsetMs(new Date(guess), tz);
	let t = guess - o1;
	const o2 = offsetMs(new Date(t), tz);
	if (o2 !== o1) {
		const t2 = guess - o2;
		t = offsetMs(new Date(t2), tz) === o2 ? Math.min(t, t2) : Math.max(t, t2);
	}
	return new Date(t);
}

/** Minutes since midnight for an HH:MM time. */
export function minutesOf(time: string): number {
	const [h, m] = time.split(':').map(Number);
	return h * 60 + m;
}

/** Hours between two times, rounded to two decimals (for the hours CSV). */
export function hoursBetween(start: Date, end: Date): number {
	return Math.round(((end.getTime() - start.getTime()) / 3_600_000) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Repeats
// ---------------------------------------------------------------------------

export interface SeriesPattern {
	frequency: Frequency;
	startsOn: string;
	endsOn: string | null;
}

/** The days a repeat falls on between from and to (both included). */
export function seriesDays(s: SeriesPattern, from: string, to: string): string[] {
	const last = s.endsOn && s.endsOn < to ? s.endsOn : to;
	const out: string[] = [];
	if (last < s.startsOn || last < from) return out;
	if (s.frequency === 'weekly' || s.frequency === 'fortnightly') {
		const step = s.frequency === 'weekly' ? 7 : 14;
		let d = s.startsOn;
		if (from > d) d = addDays(d, Math.ceil(daysBetween(d, from) / step) * step);
		for (; d <= last; d = addDays(d, step)) out.push(d);
		return out;
	}
	// Monthly: the same weekday in the same week of the month, skipping months without one.
	const wd = weekdayOf(s.startsOn);
	const nth = weekOfMonth(s.startsOn);
	let month = `${s.startsOn.slice(0, 7)}-01`;
	for (let i = 0; i < 1200 && month <= last; i++, month = addMonths(month, 1)) {
		const first = addDays(month, (wd - weekdayOf(month) + 7) % 7);
		const d = addDays(first, (nth - 1) * 7);
		if (d.slice(0, 7) !== month.slice(0, 7)) continue;
		if (d >= s.startsOn && d >= from && d <= last) out.push(d);
	}
	return out;
}

/** Plain words for a repeat, for example "Every second Tuesday". */
export function frequencyLabel(frequency: Frequency, startsOn: string): string {
	const wd = WEEKDAYS[weekdayOf(startsOn)];
	if (frequency === 'weekly') return `Every ${wd}`;
	if (frequency === 'fortnightly') return `Every second ${wd}`;
	return `Every month on the ${ORDINALS[weekOfMonth(startsOn) - 1]} ${wd}`;
}

// ---------------------------------------------------------------------------
// Unavailable time and clashes
// ---------------------------------------------------------------------------

export interface UnavailableRule {
	repeat: 'none' | 'weekly';
	startsAt?: Date | string | null;
	endsAt?: Date | string | null;
	weekdays?: number[] | null;
	startTime?: string | null;
	endTime?: string | null;
	startsOn?: string | null;
	endsOn?: string | null;
}

export interface Interval {
	start: Date;
	end: Date;
}

const asDate = (v: Date | string) => (v instanceof Date ? v : new Date(v));

/** The blocks of time a rule covers between two local days (both included). */
export function unavailableIntervals(rule: UnavailableRule, from: string, to: string, tz: string): Interval[] {
	if (rule.repeat === 'none') {
		if (!rule.startsAt || !rule.endsAt) return [];
		const start = asDate(rule.startsAt);
		const end = asDate(rule.endsAt);
		const lo = zonedToUtc(from, '00:00', tz);
		const hi = zonedToUtc(addDays(to, 1), '00:00', tz);
		return end > lo && start < hi ? [{ start, end }] : [];
	}
	const days = rule.weekdays ?? [];
	if (!days.length || !rule.startsOn) return [];
	const first = rule.startsOn > from ? rule.startsOn : from;
	const last = rule.endsOn && rule.endsOn < to ? rule.endsOn : to;
	const out: Interval[] = [];
	for (let d = first; d <= last; d = addDays(d, 1)) {
		if (!days.includes(weekdayOf(d))) continue;
		if (rule.startTime && rule.endTime) out.push({ start: zonedToUtc(d, rule.startTime, tz), end: zonedToUtc(d, rule.endTime, tz) });
		else out.push({ start: zonedToUtc(d, '00:00', tz), end: zonedToUtc(addDays(d, 1), '00:00', tz) });
	}
	return out;
}

/** True when two time intervals overlap (touching ends do not count). */
export function overlaps(a: Interval, b: Interval): boolean {
	return a.start < b.end && b.start < a.end;
}

export interface ClashEntry {
	id?: number;
	userId: string;
	startsAt: Date;
	endsAt: Date;
}

/**
 * Why rostering someone at this time needs a second look: they are unavailable, or already on
 * another duty that overlaps. `others` are that person's other scheduled entries.
 */
export function clashes(entry: ClashEntry, unavailable: Interval[], others: ClashEntry[]): { unavailable: boolean; doubleBooked: boolean } {
	const iv = { start: entry.startsAt, end: entry.endsAt };
	return {
		unavailable: unavailable.some((u) => overlaps(iv, u)),
		doubleBooked: others.some((o) => o.userId === entry.userId && o.id !== entry.id && overlaps(iv, { start: o.startsAt, end: o.endsAt }))
	};
}

// ---------------------------------------------------------------------------
// Calendar views
// ---------------------------------------------------------------------------

/** The days a view shows around a day. Agenda shows four weeks from that day. */
export function viewRange(view: RosterView, day: string, weekStart: number): { from: string; to: string } {
	if (view === 'day') return { from: day, to: day };
	if (view === 'week') {
		const from = startOfWeek(day, weekStart);
		return { from, to: addDays(from, 6) };
	}
	if (view === 'agenda') return { from: day, to: addDays(day, 27) };
	const first = `${day.slice(0, 7)}-01`;
	const from = startOfWeek(first, weekStart);
	const lastOfMonth = addDays(addMonths(first, 1), -1);
	const to = addDays(startOfWeek(lastOfMonth, weekStart), 6);
	return { from, to };
}

/** The day the Previous and Next buttons move to. */
export function stepDay(view: RosterView, day: string, dir: 1 | -1): string {
	if (view === 'month') return addMonths(`${day.slice(0, 7)}-01`, dir);
	if (view === 'week') return addDays(day, 7 * dir);
	if (view === 'agenda') return addDays(day, 28 * dir);
	return addDays(day, dir);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A long label for a day, such as "Saturday 12 December 2026". */
export function longDay(day: string): string {
	return `${WEEKDAYS[weekdayOf(day)]} ${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
}

/** The heading over a view, such as "December 2026" or "7 to 13 December 2026". */
export function viewTitle(view: RosterView, from: string, to: string, day: string): string {
	const m = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1];
	const n = (d: string) => Number(d.slice(8, 10));
	if (view === 'month') return `${m(day)} ${day.slice(0, 4)}`;
	if (view === 'day') return longDay(day);
	if (from.slice(0, 7) === to.slice(0, 7)) return `${n(from)} to ${n(to)} ${m(to)} ${to.slice(0, 4)}`;
	if (from.slice(0, 4) === to.slice(0, 4)) return `${n(from)} ${m(from)} to ${n(to)} ${m(to)} ${to.slice(0, 4)}`;
	return `${n(from)} ${m(from)} ${from.slice(0, 4)} to ${n(to)} ${m(to)} ${to.slice(0, 4)}`;
}

/**
 * Side by side columns for blocks that overlap in a day (ported from Rosty's calendar view):
 * each block takes the first column that is free when it starts.
 */
export function layoutColumns<T extends { id: number | string; start: number; end: number }>(items: T[]): Map<T['id'], { col: number; cols: number }> {
	const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
	const out = new Map<T['id'], { col: number; cols: number }>();
	// Group blocks that overlap one another, so each group gets its own column count.
	let group: { item: T; col: number }[] = [];
	let groupEnd = -Infinity;
	const columnsEnd: number[] = [];
	const flush = () => {
		const cols = Math.max(1, ...group.map((g) => g.col + 1));
		for (const g of group) out.set(g.item.id, { col: g.col, cols });
		group = [];
		columnsEnd.length = 0;
		groupEnd = -Infinity;
	};
	for (const item of sorted) {
		if (item.start >= groupEnd && group.length) flush();
		let col = columnsEnd.findIndex((end) => end <= item.start);
		if (col === -1) {
			col = columnsEnd.length;
			columnsEnd.push(item.end);
		} else columnsEnd[col] = item.end;
		group.push({ item, col });
		groupEnd = Math.max(groupEnd, item.end);
	}
	if (group.length) flush();
	return out;
}
