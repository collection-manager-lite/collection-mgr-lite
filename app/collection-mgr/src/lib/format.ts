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

export function formatDateTime(value: Date | string, format: DateFormat, timeZone: string) {
	const d = typeof value === 'string' ? new Date(value) : value;
	const p = parts(d, timeZone);
	return `${formatDate(d, format, timeZone)} ${p.hour}:${p.minute} ${(p.dayPeriod ?? '').toLowerCase()}`.trim();
}
