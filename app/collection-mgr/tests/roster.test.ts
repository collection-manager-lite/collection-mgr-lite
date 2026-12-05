import { describe, expect, it } from 'vitest';
import {
	addMonths,
	canManageRoster,
	clashes,
	frequencyLabel,
	layoutColumns,
	seriesDays,
	startOfWeek,
	unavailableIntervals,
	viewRange,
	viewTitle,
	zoned,
	zonedToUtc
} from '../src/lib/roster.ts';
import { isMessagesPath, isRosterPath, staffHome, staffMayOpen } from '../src/lib/server/staff-access.ts';
import { checkUserChange, validateNewUser } from '../src/lib/server/user-rules.ts';
import { buildIcs, fold, icsText } from '../src/lib/server/ical.ts';

const TZ = 'Australia/Sydney';

describe('time zones', () => {
	it('turns a Sydney local time into the right instant in summer and winter', () => {
		expect(zonedToUtc('2026-12-12', '10:00', TZ).toISOString()).toBe('2026-12-11T23:00:00.000Z'); // AEDT +11
		expect(zonedToUtc('2026-07-04', '10:00', TZ).toISOString()).toBe('2026-07-04T00:00:00.000Z'); // AEST +10
	});
	it('handles the days clocks change', () => {
		// 2026-10-04 02:00 does not exist in Sydney (clocks go forward to 03:00).
		expect(zoned(zonedToUtc('2026-10-04', '02:30', TZ), TZ).time).toBe('03:30');
		expect(zoned(zonedToUtc('2026-10-04', '10:00', TZ), TZ)).toMatchObject({ day: '2026-10-04', time: '10:00' });
		expect(zoned(zonedToUtc('2027-04-04', '10:00', TZ), TZ)).toMatchObject({ day: '2027-04-04', time: '10:00' });
	});
	it('reads an instant back as local day and time', () => {
		expect(zoned(new Date('2026-12-11T23:00:00Z'), TZ)).toEqual({ day: '2026-12-12', time: '10:00', minutes: 600 });
	});
});

describe('repeats', () => {
	it('weekly and fortnightly from the first day, inside a window', () => {
		expect(seriesDays({ frequency: 'weekly', startsOn: '2026-12-05', endsOn: null }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
		expect(seriesDays({ frequency: 'weekly', startsOn: '2026-12-05', endsOn: null }, '2026-12-13', '2026-12-31')).toEqual(['2026-12-19', '2026-12-26']);
		expect(seriesDays({ frequency: 'fortnightly', startsOn: '2026-12-05', endsOn: null }, '2026-12-06', '2027-01-31')).toEqual(['2026-12-19', '2027-01-02', '2027-01-16', '2027-01-30']);
	});
	it('stops at the until date', () => {
		expect(seriesDays({ frequency: 'weekly', startsOn: '2026-12-05', endsOn: '2026-12-19' }, '2026-12-01', '2027-03-01')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19']);
		expect(seriesDays({ frequency: 'weekly', startsOn: '2026-12-05', endsOn: '2026-12-04' }, '2026-12-01', '2027-03-01')).toEqual([]);
	});
	it('monthly falls on the same weekday of the same week, skipping months without a 5th', () => {
		// 2026-12-12 is the 2nd Saturday.
		expect(seriesDays({ frequency: 'monthly', startsOn: '2026-12-12', endsOn: null }, '2026-12-01', '2027-03-31')).toEqual(['2026-12-12', '2027-01-09', '2027-02-13', '2027-03-13']);
		// 2026-10-31 is the 5th Saturday; November and December 2026 have none (next is January 2027).
		expect(seriesDays({ frequency: 'monthly', startsOn: '2026-10-31', endsOn: null }, '2026-10-01', '2027-02-28')).toEqual(['2026-10-31', '2027-01-30']);
	});
	it('labels repeats in words', () => {
		expect(frequencyLabel('weekly', '2026-12-12')).toBe('Every Saturday');
		expect(frequencyLabel('fortnightly', '2026-12-12')).toBe('Every second Saturday');
		expect(frequencyLabel('monthly', '2026-12-12')).toBe('Every month on the 2nd Saturday');
	});
	it('adds months without running past the month end', () => {
		expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
	});
});

describe('unavailable time and clashes', () => {
	const weekly = { repeat: 'weekly' as const, weekdays: [2, 6], startTime: '09:00', endTime: '12:00', startsOn: '2026-12-01', endsOn: null };
	it('expands weekly unavailable time on the chosen days', () => {
		const iv = unavailableIntervals(weekly, '2026-12-07', '2026-12-13', TZ);
		expect(iv.map((i) => zoned(i.start, TZ).day)).toEqual(['2026-12-08', '2026-12-12']);
		expect(zoned(iv[1].end, TZ).time).toBe('12:00');
	});
	it('treats a weekly rule with no times as all day', () => {
		const iv = unavailableIntervals({ ...weekly, startTime: null, endTime: null, weekdays: [6] }, '2026-12-12', '2026-12-12', TZ);
		expect(iv).toHaveLength(1);
		expect(iv[0].end.getTime() - iv[0].start.getTime()).toBe(24 * 3_600_000);
	});
	it('keeps a one off block only when it touches the range', () => {
		const once = { repeat: 'none' as const, startsAt: zonedToUtc('2026-12-20', '00:00', TZ), endsAt: zonedToUtc('2027-01-05', '00:00', TZ) };
		expect(unavailableIntervals(once, '2026-12-28', '2027-01-03', TZ)).toHaveLength(1);
		expect(unavailableIntervals(once, '2027-01-05', '2027-01-10', TZ)).toHaveLength(0);
	});
	it('flags unavailable and double booked entries', () => {
		const at = (t: string) => zonedToUtc('2026-12-12', t, TZ);
		const entry = { id: 1, userId: 'a', startsAt: at('10:00'), endsAt: at('16:00') };
		const unav = unavailableIntervals(weekly, '2026-12-12', '2026-12-12', TZ);
		expect(clashes(entry, unav, [])).toEqual({ unavailable: true, doubleBooked: false });
		expect(clashes(entry, [], [{ id: 2, userId: 'a', startsAt: at('15:00'), endsAt: at('17:00') }])).toEqual({ unavailable: false, doubleBooked: true });
		// Touching end to start is not a clash, nor is someone else's duty, nor the entry itself.
		expect(clashes(entry, [], [{ id: 2, userId: 'a', startsAt: at('16:00'), endsAt: at('17:00') }, { id: 3, userId: 'b', startsAt: at('10:00'), endsAt: at('16:00') }, entry]).doubleBooked).toBe(false);
	});
});

describe('calendar views', () => {
	it('works out the days each view shows', () => {
		expect(startOfWeek('2026-12-05', 1)).toBe('2026-11-30');
		expect(viewRange('week', '2026-12-05', 1)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
		expect(viewRange('week', '2026-12-05', 0)).toEqual({ from: '2026-11-29', to: '2026-12-05' });
		expect(viewRange('month', '2026-12-15', 1)).toEqual({ from: '2026-11-30', to: '2027-01-03' });
		expect(viewRange('agenda', '2026-12-05', 1)).toEqual({ from: '2026-12-05', to: '2027-01-01' });
		expect(viewTitle('week', '2026-11-30', '2026-12-06', '2026-12-05')).toBe('30 November to 6 December 2026');
	});
	it('places overlapping blocks side by side', () => {
		const l = layoutColumns([
			{ id: 'a', start: 600, end: 960 },
			{ id: 'b', start: 660, end: 720 },
			{ id: 'c', start: 720, end: 780 },
			{ id: 'd', start: 1000, end: 1100 }
		]);
		expect(l.get('a')).toEqual({ col: 0, cols: 2 });
		expect(l.get('b')).toEqual({ col: 1, cols: 2 });
		expect(l.get('c')).toEqual({ col: 1, cols: 2 });
		expect(l.get('d')).toEqual({ col: 0, cols: 1 });
	});
});

describe('roles', () => {
	it('lets Staff open only the roster, messages, profile, help and About', () => {
		for (const p of ['/admin/roster', '/admin/roster/unavailable', '/admin/messages/3', '/admin/profile', '/admin/help/roster', '/admin/about', '/admin/avatar/x']) expect(staffMayOpen(p)).toBe(true);
		for (const p of ['/admin', '/admin/objects', '/admin/rosterx', '/admin/settings/roster', '/admin/media/file/1', '/admin/stocktake', '/admin/import/template', '/admin/website/preview/']) expect(staffMayOpen(p)).toBe(false);
	});
	it('knows which pages close while the roster is switched off', () => {
		for (const p of ['/admin/roster', '/admin/roster/hours', '/api/roster-feed/abc.ics']) expect(isRosterPath(p)).toBe(true);
		for (const p of ['/admin/rosterx', '/admin/messages', '/admin/settings/roster', '/admin/profile', '/admin/help/roster', '/api/v1/objects']) expect(isRosterPath(p)).toBe(false);
		for (const p of ['/admin/messages', '/admin/messages/new', '/admin/messages/4']) expect(isMessagesPath(p)).toBe(true);
		for (const p of ['/admin/messagesx', '/admin/settings/messages', '/admin/roster']) expect(isMessagesPath(p)).toBe(false);
	});
	it('sends Staff to the roster, else messages, else their profile', () => {
		expect(staffHome(true, true)).toBe('/admin/roster');
		expect(staffHome(false, true)).toBe('/admin/messages');
		expect(staffHome(false, false)).toBe('/admin/profile');
	});
	it('Admins always manage the roster; others only with the tick', () => {
		expect(canManageRoster({ role: 'admin' })).toBe(true);
		expect(canManageRoster({ role: 'user', canManageRoster: false })).toBe(false);
		expect(canManageRoster({ role: 'staff', canManageRoster: true })).toBe(true);
		expect(canManageRoster(null)).toBe(false);
	});
	it('keeps the lockout safeguards with the Staff role', () => {
		const admin = { id: 'a', role: 'admin' as const, active: true };
		expect(checkUserChange('a', admin, { role: 'staff' }, 2)).toMatch(/own Admin role/);
		expect(checkUserChange('x', admin, { role: 'staff' }, 1)).toMatch(/last active Admin/);
		expect(checkUserChange('x', admin, { role: 'staff' }, 2)).toBeNull();
		expect(validateNewUser({ firstName: 'Jo', lastName: 'Lee', email: 'jo@example.org', role: 'staff' })).toEqual({});
	});
});

describe('calendar feed', () => {
	it('escapes text and folds long lines', () => {
		expect(icsText('a, b; c\\d\ne')).toBe('a\\, b\; c\\\\d\\ne');
		const long = 'DESCRIPTION:' + 'x'.repeat(200);
		expect(fold(long).split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
	});
	it('writes events in UTC and marks cancelled ones', () => {
		const ics = buildIcs('My Museum roster', 'example.org', [
			{ id: 7, summary: 'Museum duty', description: 'Open up', start: new Date('2026-12-11T23:00:00Z'), end: new Date('2026-12-12T05:00:00Z'), updated: new Date('2026-12-01T00:00:00Z'), cancelled: false },
			{ id: 8, summary: 'Front desk', description: null, start: new Date('2026-12-12T23:00:00Z'), end: new Date('2026-12-13T01:00:00Z'), updated: new Date('2026-12-01T00:00:00Z'), cancelled: true }
		]);
		expect(ics).toContain('UID:roster-7@example.org');
		expect(ics).toContain('DTSTART:20261211T230000Z');
		expect(ics).toContain('STATUS:CANCELLED');
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
	});
});
