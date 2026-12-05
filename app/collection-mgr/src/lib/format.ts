/**
 * Date formatting that follows the Admin's Regional defaults (date format and
 * time zone). Stored values are always ISO timestamps; only display changes.
 */

export type DateFormat = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'D MMM YYYY';

function parts(d: Date, timeZone: string) {
	const f = new Intl.DateTimeFormat('en-AU', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	});
	const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
	return p as Record<string, string>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format a date in the Admin's chosen date format and time zone. */
export function formatDate(value: Date | string, format: DateFormat, timeZone: string) {
	const d = typeof value === 'string' ? new Date(value) : value;
	const p = parts(d, timeZone);
	switch (format) {
		case 'DD/MM/YYYY':
			return `${p.day}/${p.month}/${p.year}`;
		case 'MM/DD/YYYY':
			return `${p.month}/${p.day}/${p.year}`;
		case 'D MMM YYYY':
			return `${Number(p.day)} ${MONTHS[Number(p.month) - 1]} ${p.year}`;
		default:
			return `${p.year}-${p.month}-${p.day}`;
	}
}

/** Format a date and time in the Admin's chosen date format and time zone, with a 12 hour clock. */
export function formatDateTime(value: Date | string, format: DateFormat, timeZone: string) {
	const d = typeof value === 'string' ? new Date(value) : value;
	const p = parts(d, timeZone);
	return `${formatDate(d, format, timeZone)} ${p.hour}:${p.minute} ${(p.dayPeriod ?? '').toLowerCase()}`.trim();
}

/** Format a date only value (YYYY-MM-DD, no time zone) in the Admin's date format. */
export function formatDay(value: string | null | undefined, format: DateFormat): string {
	if (!value) return '';
	const [y, mo, d] = value.slice(0, 10).split('-');
	if (!y || !mo || !d) return value;
	switch (format) {
		case 'DD/MM/YYYY':
			return `${d}/${mo}/${y}`;
		case 'MM/DD/YYYY':
			return `${mo}/${d}/${y}`;
		case 'D MMM YYYY':
			return `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}`;
		default:
			return `${y}-${mo}-${d}`;
	}
}

/** Today's date (YYYY-MM-DD) in a time zone. */
/** The calendar day (YYYY-MM-DD) of a moment in a time zone. */
export function dayIn(value: Date | string, timeZone: string): string {
	const p = parts(new Date(value), timeZone);
	return `${p.year}-${p.month}-${p.day}`;
}

/** Today's date (YYYY-MM-DD) in the given time zone, not the server's. */
export function todayIn(timeZone: string): string {
	const p = parts(new Date(), timeZone);
	return `${p.year}-${p.month}-${p.day}`;
}

/** Whole days between a YYYY-MM-DD date and today. */
export function daysSince(value: string | null | undefined, timeZone: string): number | null {
	if (!value) return null;
	const a = Date.parse(value.slice(0, 10) + 'T00:00:00Z');
	const b = Date.parse(todayIn(timeZone) + 'T00:00:00Z');
	return Math.round((b - a) / 86_400_000);
}

/** Format an amount with its currency code, falling back to plain text for an unknown code. */
export function formatMoney(amount: number, currency: string): string {
	try {
		return new Intl.NumberFormat('en-AU', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);
	} catch {
		return `${currency} ${amount.toFixed(2)}`;
	}
}
