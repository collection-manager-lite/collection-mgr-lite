/**
 * CSV import: the fields a file can fill, how column names are matched to
 * them, and the checks each row must pass. Pure functions, so they are unit
 * tested; the database side is in server/import.ts.
 */
import { validAccessionNumber, normaliseLocationCode } from './numbering.ts';
import { parseUserFieldValue, USER_FIELD_TYPE_INFO, type UserFieldDef } from './user-fields.ts';

export type ImportMode = 'received' | 'accessioned';

export type FieldKind = 'text' | 'longtext' | 'number' | 'year' | 'date' | 'multi' | 'lookup' | 'location' | 'visibility' | 'accession' | 'group' | 'party' | 'userfield';

/** The parts of a user field definition CSV import needs. */
export type ImportUserField = Pick<UserFieldDef, 'code' | 'name' | 'dataType' | 'choices' | 'legacyKey'>;

/** Key of a user field in mapped rows: "uf:UF-0001". */
export const userFieldKey = (code: string) => `uf:${code}`;

export interface ImportField {
	key: string;
	/** Column heading used in the template. */
	header: string;
	kind: FieldKind;
	/** Pick list for lookup fields. */
	list?: 'object_type' | 'material' | 'condition' | 'restricted_reason' | 'acquisition_method' | 'entry_reason' | 'hazard';
	hint: string;
	aliases?: string[];
	requiredFor?: ImportMode[];
	/** The user field this column fills (kind userfield). */
	userField?: ImportUserField;
}

/**
 * Measurements use the units chosen in Settings, Defaults; `unit` fills in the template heading.
 * User fields come last, headed by their name and also matched by their code (and by the old
 * custom_text_1 style heading when a field replaced one of the fixed custom fields).
 */
export function importFields(units: { length: string; weight: string }, userFields: ImportUserField[]): ImportField[] {
	return [
		{ key: 'title', header: 'title', kind: 'text', hint: 'Short name of the object. Required.', aliases: ['name', 'object name'], requiredFor: ['received', 'accessioned'] },
		{ key: 'location_code', header: 'location_code', kind: 'location', hint: 'Code of an existing location, for example STORE-A. Required.', aliases: ['location', 'location code', 'current location'], requiredFor: ['received', 'accessioned'] },
		{ key: 'accession_number', header: 'accession_number', kind: 'accession', hint: 'Kept exactly as written. Required when importing an existing collection.', aliases: ['accession no', 'accession', 'acc no', 'registration number'], requiredFor: ['accessioned'] },
		{ key: 'description', header: 'description', kind: 'longtext', hint: 'Plain text.' },
		{ key: 'object_type', header: 'object_type', kind: 'lookup', list: 'object_type', hint: 'Matched to the Object type pick list; new values are added.', aliases: ['type', 'object type', 'classification'] },
		{ key: 'materials', header: 'materials', kind: 'multi', list: 'material', hint: 'Separate several with semicolons, for example Wood; Metal.', aliases: ['material', 'medium'] },
		{ key: 'subject_tags', header: 'subject_tags', kind: 'multi', hint: 'Separate several with semicolons.', aliases: ['tags', 'subjects', 'keywords', 'subject'] },
		{ key: 'maker', header: 'maker', kind: 'text', hint: 'Person or company who made it.', aliases: ['artist', 'creator', 'manufacturer', 'author'] },
		{ key: 'date_made', header: 'date_made', kind: 'text', hint: 'As you would write it, for example "about 1920s".', aliases: ['date', 'production date'] },
		{ key: 'date_made_from', header: 'date_made_from', kind: 'year', hint: 'Earliest year, for searching (for example 1920).', aliases: ['year from', 'earliest year'] },
		{ key: 'date_made_to', header: 'date_made_to', kind: 'year', hint: 'Latest year (for example 1929).', aliases: ['year to', 'latest year'] },
		{ key: 'height', header: `height_${units.length}`, kind: 'number', hint: `Height in ${units.length}.`, aliases: ['height'] },
		{ key: 'width', header: `width_${units.length}`, kind: 'number', hint: `Width in ${units.length}.`, aliases: ['width'] },
		{ key: 'depth', header: `depth_${units.length}`, kind: 'number', hint: `Depth in ${units.length}.`, aliases: ['depth', 'length'] },
		{ key: 'weight', header: `weight_${units.weight}`, kind: 'number', hint: `Weight in ${units.weight}.`, aliases: ['weight'] },
		{ key: 'dimensions_note', header: 'dimensions_note', kind: 'text', hint: 'Anything the numbers do not say.', aliases: ['dimensions', 'measurements'] },
		{ key: 'credit_line', header: 'credit_line', kind: 'text', hint: 'For example "Gift of the Smith family".', aliases: ['credit'] },
		{ key: 'inscription', header: 'inscription', kind: 'text', hint: 'Inscriptions and marks.', aliases: ['inscriptions', 'marks'] },
		{ key: 'condition', header: 'condition', kind: 'lookup', list: 'condition', hint: 'Matched to the Condition pick list.' },
		{ key: 'condition_note', header: 'condition_note', kind: 'text', hint: 'Staff only.' },
		{ key: 'condition_date', header: 'condition_date', kind: 'date', hint: 'YYYY-MM-DD.' },
		{ key: 'hazards', header: 'hazards', kind: 'multi', list: 'hazard', hint: 'Hazard types, separated by semicolons, for example Asbestos; Lead. New names are added to the Hazard types pick list. Staff only.', aliases: ['hazard', 'hazardous', 'handling hazards'] },
		{ key: 'hazard_note', header: 'hazard_note', kind: 'text', hint: 'Handling notes for the hazards. Staff only.', aliases: ['handling note', 'handling notes', 'handling'] },
		{ key: 'collection', header: 'collection', kind: 'group', hint: 'Collection group name; new names are added.', aliases: ['collection group', 'group'] },
		{ key: 'visibility', header: 'visibility', kind: 'visibility', hint: 'Public, Private or Restricted. Empty means the default from Settings.' },
		{ key: 'restricted_reason', header: 'restricted_reason', kind: 'lookup', list: 'restricted_reason', hint: 'Needed when visibility is Restricted.' },
		{ key: 'source', header: 'source', kind: 'party', hint: 'Who it came from (donor, vendor). Staff only.', aliases: ['donor', 'vendor', 'from', 'acquired from'] },
		{ key: 'acquisition_method', header: 'acquisition_method', kind: 'lookup', list: 'acquisition_method', hint: 'For example Donation or Purchase.', aliases: ['method', 'acquisition method'] },
		{ key: 'acquisition_date', header: 'acquisition_date', kind: 'date', hint: 'YYYY-MM-DD.', aliases: ['date acquired'] },
		{ key: 'entry_date', header: 'entry_date', kind: 'date', hint: 'Date it arrived, YYYY-MM-DD. Empty means today.', aliases: ['date received', 'received'] },
		{ key: 'entry_reason', header: 'entry_reason', kind: 'lookup', list: 'entry_reason', hint: 'For example Potential acquisition.' },
		{ key: 'notes', header: 'notes', kind: 'longtext', hint: 'Staff only.', aliases: ['note', 'comments'] },
		{ key: 'images', header: 'images', kind: 'text', hint: 'Image file names in the images zip, separated by semicolons. The first becomes the primary image. Empty: files named after the accession number are used.', aliases: ['image', 'files', 'filenames', 'image files', 'photos'] },
		...userFields.map(
			(f): ImportField => ({
				key: userFieldKey(f.code),
				header: f.name,
				kind: 'userfield',
				hint: userFieldHint(f),
				aliases: [f.code, ...(f.legacyKey ? [LEGACY_HEADINGS[f.legacyKey] ?? f.legacyKey] : [])],
				userField: f
			})
		)
	];
}

/** Column headings the five fixed custom fields had before user fields (the Team, 10 December 2026). */
const LEGACY_HEADINGS: Record<string, string> = { text1: 'custom_text_1', text2: 'custom_text_2', text3: 'custom_text_3', date1: 'custom_date_1', date2: 'custom_date_2' };

function userFieldHint(f: ImportUserField) {
	const base = `User field ${f.code} (${USER_FIELD_TYPE_INFO[f.dataType].label}).`;
	if (f.dataType === 'date') return `${base} YYYY-MM-DD.`;
	if (f.dataType === 'boolean') return `${base} Yes or No.`;
	if (f.dataType === 'choice') return `${base} One of: ${f.choices.join('; ')}.`;
	if (f.dataType === 'link') return `${base} A web address starting with https://.`;
	return base;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Match column headings to fields by key, heading or a common alternative name. */
export function autoMap(headers: string[], fields: ImportField[]): Record<string, string> {
	const out: Record<string, string> = {};
	const used = new Set<string>();
	for (const h of headers) {
		const n = norm(h);
		if (!n) continue;
		const f =
			fields.find((x) => !used.has(x.key) && (norm(x.key) === n || norm(x.header) === n)) ??
			fields.find((x) => !used.has(x.key) && (x.aliases ?? []).some((a) => norm(a) === n));
		if (f) {
			out[h] = f.key;
			used.add(f.key);
		}
	}
	return out;
}

export interface RowProblem {
	row: number;
	field: string;
	message: string;
}

export interface CheckContext {
	mode: ImportMode;
	/** Upper case codes of active locations. */
	locationCodes: Set<string>;
	/** Retired location codes, for a clearer message. */
	retiredCodes: Set<string>;
	/** Accession numbers already in use. */
	existingAccessions: Set<string>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(v: string) {
	if (!DATE_RE.test(v)) return false;
	const d = new Date(`${v}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Turn a CSV row into field values using the mapping (column heading > field key). */
export function mapRow(row: Record<string, string>, mapping: Record<string, string>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [col, key] of Object.entries(mapping)) {
		if (!key) continue;
		const v = (row[col] ?? '').trim();
		if (v) out[key] = v;
	}
	return out;
}

/**
 * Check every row. Location codes are checked separately so the whole batch
 * can be rejected with a clear list when any code is unknown.
 */
export function checkRows(rows: Record<string, string>[], fields: ImportField[], ctx: CheckContext) {
	const problems: RowProblem[] = [];
	const unknownLocations: { row: number; code: string; retired: boolean }[] = [];
	const seenAccessions = new Map<string, number>();
	const byKey = new Map(fields.map((f) => [f.key, f]));
	rows.forEach((r, i) => {
		const row = i + 2; // spreadsheet row number (row 1 is the heading)
		const add = (field: string, message: string) => problems.push({ row, field, message });
		for (const f of fields) {
			if (f.requiredFor?.includes(ctx.mode) && !r[f.key]) add(f.header, `${f.header} is required.`);
		}
		for (const [key, v] of Object.entries(r)) {
			const f = byKey.get(key);
			if (!f || !v) continue;
			switch (f.kind) {
				case 'number':
					if (!Number.isFinite(Number(v)) || Number(v) < 0) add(f.header, `"${v}" is not a number.`);
					break;
				case 'year':
					if (!/^-?\d{1,4}$/.test(v)) add(f.header, `"${v}" is not a year, for example 1920.`);
					break;
				case 'date':
					if (!validDate(v)) add(f.header, `"${v}" is not a date in the form YYYY-MM-DD.`);
					break;
				case 'visibility':
					if (!['public', 'private', 'restricted'].includes(v.toLowerCase())) add(f.header, 'Use Public, Private or Restricted.');
					break;
				case 'text':
					if (v.length > 500) add(f.header, 'Too long (500 characters at most).');
					break;
				case 'userfield': {
					const r = parseUserFieldValue({ ...f.userField!, name: f.header }, v);
					if ('error' in r) add(f.header, r.error);
					break;
				}
				case 'accession': {
					const bad = validAccessionNumber(v);
					if (bad) add(f.header, bad);
					else if (ctx.existingAccessions.has(v)) add(f.header, `${v} is already used by another object.`);
					else if (seenAccessions.has(v)) add(f.header, `${v} is also on row ${seenAccessions.get(v)}.`);
					else seenAccessions.set(v, row);
					break;
				}
				case 'location': {
					const code = normaliseLocationCode(v);
					if (!ctx.locationCodes.has(code)) unknownLocations.push({ row, code, retired: ctx.retiredCodes.has(code) });
					break;
				}
			}
		}
		if (r.visibility?.toLowerCase() === 'restricted' && !r.restricted_reason) add('restricted_reason', 'Restricted objects need a restricted_reason.');
		if (r.date_made_from && r.date_made_to && Number(r.date_made_from) > Number(r.date_made_to)) add('date_made_to', 'The latest year is before the earliest year.');
		if (ctx.mode === 'received' && r.accession_number) add('accession_number', 'New arrivals have no accession number yet. Choose "Existing collection" to keep accession numbers.');
	});
	return { problems, unknownLocations };
}

/** Image types the images zip may hold, by file extension. */
export const ZIP_IMAGE_TYPES: Record<string, string> = {
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	tif: 'image/tiff',
	tiff: 'image/tiff',
	avif: 'image/avif',
	gif: 'image/gif',
	heic: 'image/heic',
	heif: 'image/heif'
};

/**
 * The image MIME type for a file in an images zip, judged by its extension, or null when it is not an accepted image.
 */
export function zipImageType(path: string): string | null {
	const ext = /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase() ?? '';
	return ZIP_IMAGE_TYPES[ext] ?? null;
}

const baseName = (path: string) => path.split('/').pop() ?? path;
const SEPARATORS = new Set(['_', '-', ' ', '(']);

/**
 * Match the files in an images zip to rows.
 *
 * - A row with an `images` value lists file names (separated by semicolons),
 *   matched to the zip by name, ignoring folders and letter case. A listed
 *   file missing from the zip is a problem for that row.
 * - Otherwise, when the row has an accession number, files named after it are
 *   used: "2026.1.3.jpg", then "2026.1.3-2.jpg", "2026.1.3_back.jpg" and so on.
 *
 * The first file for a row becomes its primary image.
 */
export function matchImages(rows: Record<string, string>[], zipPaths: string[]) {
	const images = zipPaths.filter((p) => !p.endsWith('/') && zipImageType(p) && !baseName(p).startsWith('.') && !p.startsWith('__MACOSX/'));
	const byName = new Map<string, string>();
	for (const p of images) {
		const k = baseName(p).toLowerCase();
		if (!byName.has(k)) byName.set(k, p);
	}
	const problems: RowProblem[] = [];
	const byRow = new Map<number, string[]>();
	const used = new Set<string>();
	const sorted = [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
	rows.forEach((r, i) => {
		const row = i + 2;
		let files: string[] = [];
		if (r.images) {
			for (const name of r.images.split(';').map((x) => x.trim()).filter(Boolean)) {
				const hit = byName.get(baseName(name).toLowerCase());
				if (!hit) problems.push({ row, field: 'images', message: `${name} is not in the images zip.` });
				else if (!files.includes(hit)) files.push(hit);
			}
		} else if (r.accession_number) {
			const acc = r.accession_number.toLowerCase();
			files = sorted
				.filter(([k]) => {
					const stem = k.replace(/\.[^.]+$/, '');
					return stem === acc || (stem.startsWith(acc) && SEPARATORS.has(stem.charAt(acc.length)));
				})
				// The exact name comes first, so "2026.1.3.jpg" is primary before "2026.1.3-2.jpg".
				.sort((a, b) => Number(b[0].replace(/\.[^.]+$/, '') === acc) - Number(a[0].replace(/\.[^.]+$/, '') === acc))
				.map(([, p]) => p);
		}
		if (files.length) {
			byRow.set(i, files);
			files.forEach((f) => used.add(f));
		}
	});
	const unused = [...byName.values()].filter((p) => !used.has(p));
	return { byRow, problems, unused, imageCount: byName.size };
}
