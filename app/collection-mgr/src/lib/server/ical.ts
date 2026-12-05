/**
 * iCalendar (RFC 5545) feed of one person's roster entries, for Google, Apple or Outlook
 * calendars. Pure, unit tested. Times are written in UTC so no time zone table is needed.
 */

export interface FeedEvent {
	id: number;
	summary: string;
	description: string | null;
	start: Date;
	end: Date;
	updated: Date;
	cancelled: boolean;
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Escape text values (backslash, semicolon, comma and new lines). */
export function icsText(s: string): string {
	return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Fold lines longer than 75 octets, as the standard asks. */
export function fold(line: string): string {
	const bytes = new TextEncoder().encode(line);
	if (bytes.length <= 75) return line;
	const out: string[] = [];
	let cur = '';
	let curBytes = 0;
	for (const ch of line) {
		const n = new TextEncoder().encode(ch).length;
		if (curBytes + n > (out.length ? 74 : 75)) {
			out.push(cur);
			cur = '';
			curBytes = 0;
		}
		cur += ch;
		curBytes += n;
	}
	out.push(cur);
	return out.join('\r\n ');
}

/** Build the iCalendar text for a feed of roster entries. */
export function buildIcs(calendarName: string, host: string, events: FeedEvent[], now = new Date()): string {
	const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Collection Manager Lite//Roster//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(calendarName)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H'];
	for (const e of events) {
		lines.push(
			'BEGIN:VEVENT',
			`UID:roster-${e.id}@${host}`,
			`DTSTAMP:${stamp(now)}`,
			`LAST-MODIFIED:${stamp(e.updated)}`,
			`DTSTART:${stamp(e.start)}`,
			`DTEND:${stamp(e.end)}`,
			`SUMMARY:${icsText(e.summary)}`
		);
		if (e.description) lines.push(`DESCRIPTION:${icsText(e.description)}`);
		lines.push(`STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT');
	}
	lines.push('END:VCALENDAR');
	return lines.map(fold).join('\r\n') + '\r\n';
}
