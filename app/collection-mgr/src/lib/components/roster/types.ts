/** Shapes the roster page passes to its calendar views (see loadRange in #lib/server/roster.ts). */

export interface RosterEntry {
	id: number;
	userId: string;
	personName: string;
	image: string | null;
	dutyId: number;
	dutyName: string;
	day: string;
	start: string;
	end: string;
	note: string | null;
	seriesId: number | null;
	repeatLabel: string | null;
	mine: boolean;
	unavailable: boolean;
	doubleBooked: boolean;
}

export interface RosterBlock {
	id: number;
	userId: string;
	personName: string;
	day: string;
	start: string;
	end: string;
	allDay: boolean;
	reason: string | null;
}

/** Plain words for why a roster entry is flagged (unavailable, double booked), or an empty string. */
export function clashText(e: Pick<RosterEntry, 'unavailable' | 'doubleBooked'>): string {
	return [e.unavailable ? 'Unavailable at this time' : '', e.doubleBooked ? 'Also on another duty' : ''].filter(Boolean).join('; ');
}

/** First word of a full name, used where the calendar has little room. */
export function firstName(name: string): string {
	return name.split(' ')[0];
}
