/**
 * Object, receipt and accession numbering (pure functions, unit tested).
 *
 * Object number: permanent, given at entry, prefix + zero padded sequence,
 * for example OBJ-000123. Accession number: Year.Acquisition.Item, for
 * example 2026.3.1, with parts of an assembly adding a letter (2026.3.1a).
 */

/** An object, receipt or loan number from its prefix, digit count and sequence, for example OBJ-000123. */
export function formatSequenceNumber(prefix: string, digits: number, n: number): string {
	return `${prefix}${String(n).padStart(Math.max(1, digits), '0')}`;
}

/**
 * Sort key so accession numbers sort naturally: every run of digits is padded
 * to 10 places, so 2026.3.10 sorts after 2026.3.9 and legacy numbers such as
 * "A-12" still sort sensibly.
 */
export function accessionSortKey(accession: string): string {
	return accession
		.trim()
		.toLowerCase()
		.replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, '').padStart(10, '0'));
}

export interface AccessionParts {
	year: number;
	acquisition: number;
	item: number;
	part: string;
}

const ACCESSION_RE = /^(\d{4})\.(\d+)\.(\d+)([a-z]*)$/i;

/** Parse a Year.Acquisition.Item number, or null for legacy formats. */
export function parseAccession(value: string): AccessionParts | null {
	const m = ACCESSION_RE.exec(value.trim());
	if (!m) return null;
	return { year: Number(m[1]), acquisition: Number(m[2]), item: Number(m[3]), part: m[4].toLowerCase() };
}

/** An accession number in the form Year.Acquisition.Item with an optional part letter, for example 2026.3.1a. */
export function formatAccession(year: number, acquisition: number, item: number, part = ''): string {
	return `${year}.${acquisition}.${item}${part}`;
}

/** The next free acquisition number for a year, given the accession numbers in use. */
export function nextAcquisitionNumber(existing: Iterable<string>, year: number): number {
	let max = 0;
	for (const n of existing) {
		const p = parseAccession(n);
		if (p && p.year === year && p.acquisition > max) max = p.acquisition;
	}
	return max + 1;
}

/** The next free item number within one acquisition. */
export function nextItemNumber(existing: Iterable<string>, year: number, acquisition: number): number {
	let max = 0;
	for (const n of existing) {
		const p = parseAccession(n);
		if (p && p.year === year && p.acquisition === acquisition && p.item > max) max = p.item;
	}
	return max + 1;
}

/** Letter for the nth part of an assembly: 0 > a, 25 > z, 26 > aa, 27 > ab. */
export function partLetter(index: number): string {
	let n = index;
	let out = '';
	do {
		out = String.fromCharCode(97 + (n % 26)) + out;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return out;
}

/** Objects may only be accessioned with a number that looks sane: no spaces at the ends, not empty, not too long. */
export function validAccessionNumber(value: string): string | null {
	const v = value.trim();
	if (!v) return 'Enter an accession number.';
	if (v.length > 40) return 'Accession numbers can be at most 40 characters.';
	if (/[\s]/.test(v)) return 'Accession numbers cannot contain spaces.';
	return null;
}

/** Normalise a location code: upper case, spaces become hyphens. */
export function normaliseLocationCode(value: string): string {
	return value.trim().toUpperCase().replace(/\s+/g, '-');
}

/** Check a location code and return a plain language problem, or null when it is fine. */
export function validLocationCode(value: string): string | null {
	const v = normaliseLocationCode(value);
	if (!v) return 'Enter a short code, for example STORE-A.';
	if (v.length > 30) return 'Codes can be at most 30 characters.';
	if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(v)) return 'Use letters, numbers, hyphens, dots or slashes only.';
	return null;
}

/** Suggest a code from a name: "Store room B" > "STORE-ROOM-B". */
export function suggestLocationCode(name: string): string {
	return normaliseLocationCode(
		name
			.normalize('NFKD')
			.replace(/[^\w\s-]/g, '')
			.trim()
	)
		.replace(/_/g, '-')
		.slice(0, 30)
		.replace(/-+$/, '');
}
