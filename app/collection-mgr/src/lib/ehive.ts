/**
 * eHive importer, the parts that need no database: which eHive fields we know, how a report
 * column is recognised, the targets an Admin can send a column to, the parsers for eHive's free
 * text (dates, years, measurements, money) and the converter that turns eHive report rows into
 * version 1 objects JSON records, which the JSON import then plans, applies and can undo.
 *
 * Logic:
 *   - A column is recognised by the eHive label ("Medium and materials") or the eHive Field ID
 *     (`medium_description`), ignoring case, spaces and punctuation. eHive does not publish its
 *     report headings, so both forms are accepted and the Admin confirms every column
 *     (plans/ehive-importer-design.md, section 3; the Team, 11 December 2026).
 *   - Each column has one target. Targets for a single value (title, accession number) take one
 *     column; notes, stories and user fields can collect several columns as "Label: value" lines.
 *   - Repeating eHive fields arrive joined by the delimiter chosen when the report was made
 *     (pipe recommended). Multi value targets split on it and on new lines.
 *   - Parsers never guess: text that does not clearly hold a year, date or measurement is kept as
 *     text and reported as a warning.
 *
 * See plans/ehive-importer-design.md and docs/object-json.md.
 */

/** Where an eHive column can go. `uf:<code>` is an existing user field, `new:<type>` asks for a new one. */
export type EhiveTarget = string;

/** A fixed target an Admin can choose for a column. */
export interface EhiveTargetInfo {
	/** Target id stored in the mapping. */
	id: string;
	/** Label in the target picker. */
	label: string;
	/** Picker group. */
	group: 'Record' | 'Description' | 'Production' | 'Physical' | 'Location and condition' | 'Acquisition and valuation' | 'Publishing' | 'Stories' | 'Other';
	/** True when only one column may use it. */
	single?: boolean;
}

/** The import field layout: every fixed target, in picker order. */
export const EHIVE_TARGETS: EhiveTargetInfo[] = [
	{ id: 'accessionNumber', label: 'Accession number', group: 'Record', single: true },
	{ id: 'ehiveId', label: 'eHive record id (kept in a user field)', group: 'Record', single: true },
	{ id: 'title', label: 'Title', group: 'Record', single: true },
	{ id: 'objectType', label: 'Object type (pick list)', group: 'Record', single: true },
	{ id: 'collection', label: 'Collection', group: 'Record', single: true },
	{ id: 'description', label: 'Description', group: 'Description', single: true },
	{ id: 'descriptionFallback', label: 'Description, when the main one is empty', group: 'Description', single: true },
	{ id: 'inscription', label: 'Inscription', group: 'Description', single: true },
	{ id: 'creditLine', label: 'Credit line', group: 'Description', single: true },
	{ id: 'tags', label: 'Subject tags', group: 'Description', single: true },
	{ id: 'maker', label: 'Maker', group: 'Production', single: true },
	{ id: 'makerRole', label: 'Maker role (added after the maker)', group: 'Production', single: true },
	{ id: 'otherMaker', label: 'Other maker (added to Maker)', group: 'Production', single: true },
	{ id: 'otherMakerRole', label: 'Other maker role', group: 'Production', single: true },
	{ id: 'dateMade', label: 'Date made (years read from it)', group: 'Production', single: true },
	{ id: 'materials', label: 'Materials (pick list)', group: 'Physical', single: true },
	{ id: 'measurements', label: 'Measurements (sizes read from it)', group: 'Physical', single: true },
	{ id: 'dimensionsNote', label: 'Dimensions note', group: 'Physical' },
	{ id: 'location', label: 'Current location (mapped to a code)', group: 'Location and condition', single: true },
	{ id: 'conditionLabel', label: 'Condition (pick list)', group: 'Location and condition', single: true },
	{ id: 'conditionNote', label: 'Condition note', group: 'Location and condition' },
	{ id: 'conditionDate', label: 'Condition date', group: 'Location and condition', single: true },
	{ id: 'hazards', label: 'Hazards (Hazard types pick list)', group: 'Location and condition', single: true },
	{ id: 'hazardNote', label: 'Handling notes', group: 'Location and condition' },
	{ id: 'acquisitionDate', label: 'Acquisition date', group: 'Acquisition and valuation', single: true },
	{ id: 'acquisitionNote', label: 'Acquisition note', group: 'Acquisition and valuation' },
	{ id: 'valuationAmount', label: 'Valuation amount', group: 'Acquisition and valuation', single: true },
	{ id: 'valuationDate', label: 'Valuation date', group: 'Acquisition and valuation', single: true },
	{ id: 'valuationType', label: 'Valuation type', group: 'Acquisition and valuation', single: true },
	{ id: 'valuationValuer', label: 'Valuer', group: 'Acquisition and valuation', single: true },
	{ id: 'valuationNotes', label: 'Valuation notes', group: 'Acquisition and valuation' },
	{ id: 'published', label: 'Published in eHive (sets visibility)', group: 'Publishing', single: true },
	{ id: 'restriction', label: 'Restriction (makes the record Restricted)', group: 'Publishing', single: true },
	{ id: 'rights', label: 'Rights type (for images)', group: 'Publishing', single: true },
	{ id: 'deaccession', label: 'Deaccessioned when filled in', group: 'Publishing' },
	{ id: 'story:significance', label: 'Story: Significance (Private)', group: 'Stories' },
	{ id: 'story:provenance', label: 'Story: Provenance (Private)', group: 'Stories' },
	{ id: 'story:subject', label: 'Story: About the subject (follows the record)', group: 'Stories' },
	{ id: 'story:other', label: 'Story: More from eHive (Private)', group: 'Stories' },
	{ id: 'notes', label: 'Staff notes (added as a line)', group: 'Other' },
	{ id: 'skip', label: 'Skip this column', group: 'Other' }
];

/** Stories the importer writes, by target, with their titles. */
export const EHIVE_STORIES: Record<string, { title: string; followsRecord: boolean }> = {
	'story:significance': { title: 'Significance', followsRecord: false },
	'story:provenance': { title: 'Provenance', followsRecord: false },
	'story:subject': { title: 'About the subject', followsRecord: true },
	'story:other': { title: 'More from eHive', followsRecord: false }
};

/** User field types the importer can create for a column. */
export const EHIVE_NEW_FIELD_TYPES = ['text', 'longtext', 'number', 'date'] as const;
/** One of EHIVE_NEW_FIELD_TYPES. */
export type EhiveNewFieldType = (typeof EHIVE_NEW_FIELD_TYPES)[number];

/** Name of the user field that keeps each record's eHive id, so re-runs and images match it. */
export const EHIVE_ID_FIELD_NAME = 'eHive record id';

/** An eHive field we know: its label, Field ID and other names, and the target we suggest. */
export interface EhiveField {
	label: string;
	/** eHive Field ID where eHive's field help gives one that differs from the label. */
	fieldId?: string;
	aliases?: string[];
	target: EhiveTarget;
}

const nf = (type: EhiveNewFieldType) => `new:${type}`;

/**
 * Every eHive object field listed in eHive's field help (detail, core, public, acquisition,
 * administration, conservation and valuation fields), with the target we suggest. Field IDs are
 * the ones eHive's help pages show; the others are matched by label.
 */
export const EHIVE_FIELDS: EhiveField[] = [
	// Record
	{ label: 'Object record id', aliases: ['objectRecordId', 'Record ID', 'eHive ID', 'eHive record id', 'Object record ID', 'ID'], target: 'ehiveId' },
	{ label: 'Object number', fieldId: 'object_number', target: 'accessionNumber' },
	{ label: 'Accession date', fieldId: 'accession_date', target: 'acquisitionDate' },
	{ label: 'Name/title', fieldId: 'name', aliases: ['Name', 'Title'], target: 'title' },
	{ label: 'Controlling institution', target: nf('text') },
	{ label: 'Collection type', target: nf('text') },
	{ label: 'Classification', target: nf('text') },
	{ label: 'Object type', fieldId: 'object_type', target: 'objectType' },
	{ label: 'Dublin Core', target: 'skip' },
	{ label: 'Catalogue type', aliases: ['catalogueType'], target: nf('text') },
	// Description
	{ label: 'Public description', fieldId: 'web_public_description', aliases: ['About this object', 'Public description (About this object)'], target: 'description' },
	{ label: 'Brief description', fieldId: 'brief_description', target: 'descriptionFallback' },
	// Production
	{ label: 'Creator (or Maker)', fieldId: 'primary_creator_maker', aliases: ['Creator', 'Maker', 'Primary creator/maker'], target: 'maker' },
	{ label: 'Creator role (or Maker role)', fieldId: 'primary_creator_maker_role', aliases: ['Creator role', 'Maker role'], target: 'makerRole' },
	{ label: 'Date made', fieldId: 'date_made', target: 'dateMade' },
	{ label: 'Period', fieldId: 'period', target: nf('text') },
	{ label: 'Place made', fieldId: 'place_made', target: nf('text') },
	{ label: 'Place notes', target: nf('longtext') },
	{ label: 'Production notes', target: nf('longtext') },
	{ label: 'Other maker', target: 'otherMaker' },
	{ label: 'Other maker role', target: 'otherMakerRole' },
	// Location
	{ label: 'Location history', target: 'notes' },
	{ label: 'Location history date', target: 'notes' },
	{ label: 'Location history notes', target: 'notes' },
	{ label: 'Place mark', target: 'notes' },
	{ label: 'Current location', fieldId: 'current_location', aliases: ['Location'], target: 'location' },
	{ label: 'General location notes', aliases: ['Location notes'], target: 'notes' },
	// Parts
	{ label: 'Item count', target: nf('number') },
	{ label: 'Item count notes', target: nf('text') },
	{ label: 'Part ID number', aliases: ['Part ID'], target: nf('text') },
	{ label: 'Part description', target: nf('longtext') },
	{ label: 'Part/holdings', aliases: ['Parts/holdings'], target: nf('longtext') },
	// Physical
	{ label: 'Medium and materials', fieldId: 'medium_description', aliases: ['Materials', 'Medium'], target: 'materials' },
	{ label: 'Physical characteristics', target: nf('longtext') },
	{ label: 'Style and iconography', target: nf('longtext') },
	{ label: 'Technique', target: nf('text') },
	{ label: 'Inscription and marks', aliases: ['Inscriptions and marks', 'Inscription'], target: 'inscription' },
	{ label: 'Language', target: nf('text') },
	{ label: 'Mounting and framing', target: nf('text') },
	{ label: 'Measurements', fieldId: 'measurement_description', aliases: ['Dimensions'], target: 'measurements' },
	// Context
	{ label: 'Significance', aliases: ['Statement of significance'], target: 'story:significance' },
	{ label: 'Subject and association description', target: 'story:subject' },
	{ label: 'Subject and association keywords', aliases: ['Subject keywords', 'Keywords'], target: 'tags' },
	{ label: 'Related objects', target: nf('longtext') },
	{ label: 'Related object notes', target: nf('longtext') },
	{ label: 'Related object type', target: nf('text') },
	// Other details
	{ label: 'Other name/title', target: nf('text') },
	{ label: 'Other name/title notes', target: nf('longtext') },
	{ label: 'Other name/title type', target: nf('text') },
	{ label: 'Other number', target: nf('text') },
	{ label: 'Other number type', target: nf('text') },
	{ label: 'General notes', target: 'notes' },
	{ label: 'Catalogued date', target: 'notes' },
	{ label: 'Cataloguer', target: 'notes' },
	{ label: 'Packing details', target: 'notes' },
	// Acquisition
	{ label: 'Acquisition notes', aliases: ['General notes acquisition'], target: 'acquisitionNote' },
	{ label: 'Named collection', target: 'collection' },
	{ label: 'Credit line', target: 'creditLine' },
	{ label: 'Provenance date', target: 'story:provenance' },
	{ label: 'Provenance details', target: 'story:provenance' },
	{ label: 'Provenance person', target: 'story:provenance' },
	{ label: 'Provenance place', target: 'story:provenance' },
	{ label: 'Acquisition valuation', target: nf('number') },
	{ label: 'Acquisition price local', target: nf('number') },
	{ label: 'Acquisition price foreign', target: nf('text') },
	{ label: 'Funder', target: nf('text') },
	{ label: 'Funding amount', target: nf('number') },
	{ label: 'Funding type', target: nf('text') },
	// Administration
	{ label: 'Record status', target: nf('text') },
	{ label: 'Legal or ownership status', target: nf('text') },
	{ label: 'Restriction type', target: 'restriction' },
	{ label: 'Rights type', aliases: ['Rights', 'Copyright', 'Licence', 'License', 'Copyright licence'], target: 'rights' },
	{ label: 'Rights owner', target: nf('text') },
	{ label: 'Rights start date', target: nf('date') },
	{ label: 'Rights expiry date', target: nf('date') },
	{ label: 'Rights notes', target: nf('longtext') },
	{ label: 'Loan in details', target: 'notes' },
	{ label: 'Loan out details', target: 'notes' },
	{ label: 'Exhibition history', target: 'notes' },
	{ label: 'Deaccession status', target: 'deaccession' },
	{ label: 'Deaccession reason', target: 'notes' },
	{ label: 'Deaccession method', target: 'notes' },
	{ label: 'Deaccession date', target: 'deaccession' },
	{ label: 'Deaccession authoriser', target: 'notes' },
	{ label: 'Deaccession authoriser position', target: 'notes' },
	{ label: 'Transferred to', target: 'notes' },
	{ label: 'Deaccession proceeds', target: 'notes' },
	{ label: 'Research and attribution details', target: 'notes' },
	{ label: 'Research and attribution date', target: 'notes' },
	{ label: 'Research and attribution person', target: 'notes' },
	{ label: 'Comments', target: 'notes' },
	{ label: 'Comments date', target: 'notes' },
	{ label: 'Comments person', target: 'notes' },
	{ label: 'General flag', target: nf('text') },
	{ label: 'General notes admin', target: 'notes' },
	{ label: 'Public', aliases: ['Published', 'Public access', 'Publish', 'Is public', 'Record access'], target: 'published' },
	// Conservation
	{ label: 'Condition keyword', aliases: ['Condition'], target: 'conditionLabel' },
	{ label: 'Condition notes', target: 'conditionNote' },
	{ label: 'Condition date', target: 'conditionDate' },
	{ label: 'Condition part', target: 'conditionNote' },
	{ label: 'Condition person', target: 'conditionNote' },
	{ label: 'Risk assessed by', target: nf('text') },
	{ label: 'Risk assessment', target: nf('longtext') },
	{ label: 'Risk assessment date', target: nf('date') },
	{ label: 'Risk assessment notes', target: nf('longtext') },
	{ label: 'Risk factor', target: nf('text') },
	// Handling details become the object's handling notes (shown with its hazards) (the Team, 13 December 2026).
	{ label: 'Handling details', aliases: ['Handling notes', 'Handling'], target: 'hazardNote' },
	{ label: 'Hazards', aliases: ['Hazard', 'Hazardous materials'], target: 'hazards' },
	{ label: 'Conservation priority', target: nf('text') },
	{ label: 'Proposed treatment description', target: 'notes' },
	{ label: 'Proposed treatment date', target: 'notes' },
	{ label: 'Proposed treatment keyword', target: 'notes' },
	{ label: 'Proposed treatment notes', target: 'notes' },
	{ label: 'Proposed treatment part reference', target: 'notes' },
	{ label: 'Proposed treatment person', target: 'notes' },
	{ label: 'Completed treatment date', target: 'notes' },
	{ label: 'Completed treatment keyword', target: 'notes' },
	{ label: 'Completed treatment notes', target: 'notes' },
	{ label: 'Completed treatment part reference', target: 'notes' },
	{ label: 'Completed treatment person', target: 'notes' },
	// Valuation
	{ label: 'Valuation type', target: 'valuationType' },
	{ label: 'Valuation method', target: 'valuationNotes' },
	{ label: 'Valuation', aliases: ['Valuation amount'], target: 'valuationAmount' },
	{ label: 'Valuer', target: 'valuationValuer' },
	{ label: 'Valuation date', target: 'valuationDate' },
	{ label: 'Foreign currency type', target: 'valuationNotes' },
	{ label: 'Foreign currency value', target: 'valuationNotes' },
	{ label: 'Exchange rate to local currency', target: 'valuationNotes' },
	{ label: 'Valuation notes', target: 'valuationNotes' },
	{ label: 'Latest valuation', target: 'skip' },
	{ label: 'Latest appraisal valuation', target: 'skip' },
	{ label: 'Latest conservation valuation', target: 'skip' },
	{ label: 'Latest insurance valuation', target: 'skip' },
	{ label: 'Latest outgoing loan valuation', target: 'skip' },
	// Type specific (Art, Library, Natural science, Archaeology, Archives, Photography and multimedia)
	...[
		'Edition',
		'Portfolio title',
		'ISBN/ISSN',
		'Series title',
		'Number in series',
		'Publisher',
		'Publication date',
		'Publication place',
		'Spine label',
		'Format',
		'Carrier type',
		'Film type',
		'Sound/audio',
		'Identified by',
		'Identification date',
		'Taxonomic classification',
		'Taxonomic qualifier',
		'Taxonomic type indicator',
		'Type ID reliability level',
		'Specimen category',
		'Specimen category notes/count',
		'Specimen age',
		'Sex',
		'Field collection reference',
		'Field collection method',
		'Field collector',
		'Field collector role',
		'Field collection place description',
		'Field collection place keywords',
		'Field collection date',
		'Field collection time',
		'Site name',
		'Habitat keyword',
		'Geological formation',
		'Geological age',
		'Stratigraphy keyword',
		'Storage/preservation method'
	].map((label) => ({ label, target: nf('text') })),
	...['Taxonomic classification notes', 'Field collection notes', 'Habitat description', 'Geological formation description', 'Geological age description', 'Stratigraphy description'].map((label) => ({
		label,
		target: nf('longtext')
	}))
];

/** A heading reduced to letters and digits, so "Name/title", "name_title" and "NAME TITLE" all match. */
export function normaliseHeading(h: string): string {
	return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const KNOWN = new Map<string, EhiveField>();
for (const f of EHIVE_FIELDS) {
	for (const name of [f.label, f.fieldId, ...(f.aliases ?? [])]) {
		if (!name) continue;
		const k = normaliseHeading(name);
		if (!KNOWN.has(k)) KNOWN.set(k, f);
	}
}

/** The eHive field a report column is, by label, Field ID or alias, or null when we do not know it. */
export function recogniseColumn(header: string): EhiveField | null {
	return KNOWN.get(normaliseHeading(header)) ?? null;
}

/** The target we suggest for a column: the known field's target, or a new text field for one we do not know. */
export function suggestTarget(header: string, values: string[]): EhiveTarget {
	const known = recogniseColumn(header);
	if (known) return known.target;
	if (!values.some((v) => v.trim())) return 'skip';
	return values.some((v) => v.length > 200 || v.includes('\n')) ? nf('longtext') : nf('text');
}

/** True when a target exists (fixed, a user field code or a new field type). */
export function validTarget(t: string): boolean {
	if (EHIVE_TARGETS.some((x) => x.id === t)) return true;
	if (/^uf:UF-\d{4,}$/.test(t)) return true;
	return t.startsWith('new:') && (EHIVE_NEW_FIELD_TYPES as readonly string[]).includes(t.slice(4));
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

/** The delimiter chosen in eHive for repeating fields. */
export type EhiveDelimiter = 'pipe' | 'newline' | 'comma' | 'br';

/** Split a repeating eHive value into its parts. New lines always split; the chosen delimiter splits too. */
export function splitRepeating(value: string, delimiter: EhiveDelimiter): string[] {
	let parts = value.split(/\r?\n|<br\s*\/?>/i);
	if (delimiter === 'pipe') parts = parts.flatMap((p) => p.split('|'));
	if (delimiter === 'comma') parts = parts.flatMap((p) => p.split(','));
	return parts.map((p) => p.trim()).filter(Boolean);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
function realDate(y: number, m: number, d: number): string | null {
	const t = new Date(Date.UTC(y, m - 1, d));
	if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
	return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * A full date from eHive's free text date fields, as YYYY-MM-DD, or null. Accepts YYYY-MM-DD
 * (eHive's advice), YYYY.MM.DD, DD/MM/YYYY and DD-MM-YYYY (Australian and New Zealand order) and
 * "12 March 1920". A month or year alone is not a full date, so it is null rather than guessed.
 */
export function parseFullDate(text: string): string | null {
	const s = text.trim();
	let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s);
	if (m) return realDate(+m[1], +m[2], +m[3]);
	m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(s);
	if (m) return realDate(+m[3], +m[2], +m[1]);
	m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?,?\s+(\d{4})$/i.exec(s);
	if (m) {
		const mon = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
		if (mon >= 0) return realDate(+m[3], mon + 1, +m[1]);
	}
	return null;
}

/**
 * The earliest and latest year in a "date made" text, or null when the text does not say clearly.
 * "c. 1920" and "1920-03-01" give 1920 to 1920; "1920s" 1920 to 1929; "1920-1935" and "1920-35"
 * 1920 to 1935; "19th century" 1801 to 1900. Anything with more than two years is left alone.
 */
export function parseYears(text: string): { from: number; to: number } | null {
	const s = text.trim().toLowerCase();
	if (!s) return null;
	let m = /^(?:c\.?|ca\.?|circa|about|approx\.?)?\s*(\d{4})s$/.exec(s);
	if (m) return { from: +m[1], to: +m[1] + (+m[1] % 100 === 0 ? 99 : 9) };
	m = /(\d{1,2})(?:st|nd|rd|th)\s+century/.exec(s);
	if (m && !/\d{4}/.test(s)) return { from: (+m[1] - 1) * 100 + 1, to: +m[1] * 100 };
	m = /^(?:c\.?|ca\.?|circa|about)?\s*(\d{4})\s*(?:-|\u2013|to)\s*(?:c\.?\s*)?(\d{2}|\d{4})$/.exec(s);
	if (m) {
		const from = +m[1];
		const to = m[2].length === 2 ? Math.floor(from / 100) * 100 + +m[2] : +m[2];
		return to >= from ? { from, to } : null;
	}
	const years = [...s.matchAll(/(?<!\d)(\d{4})(?!\d)/g)].map((x) => +x[1]).filter((y) => y >= 1000 && y <= 2100);
	if (years.length === 1) return { from: years[0], to: years[0] };
	return null;
}

const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000 };

/** Sizes in millimetres and grams read from an eHive Measurements value. */
export interface ParsedMeasurements {
	heightMm?: number;
	widthMm?: number;
	depthMm?: number;
	weightG?: number;
}

/**
 * Sizes from one eHive Measurements value, or null when it is not clear. Follows eHive's advice
 * ("h 295 mm x w 22 mm", "h 13 mm x w 35 mm x d 10 mm", "h 56 mm x l 160 mm x w 14 mm") and also
 * reads "120 x 80 x 40 mm" as height, width and depth. Length goes to width, and then a w beside
 * it goes to depth. A weight such as "2.5 kg" is read when it is the whole value or a part.
 * Without a unit nothing is read, because millimetres and centimetres cannot be told apart.
 */
export function parseMeasurements(text: string): ParsedMeasurements | null {
	const s = text.trim().toLowerCase().replace(/×/g, 'x').replace(/,(?=\d)/g, '.');
	if (!s) return null;
	const out: ParsedMeasurements = {};
	const weight = /(?:^|;\s*|\bweight\s*:?\s*|\bwt\.?\s*)(\d+(?:\.\d+)?)\s*(kg|g)\b/.exec(s);
	let rest = s;
	if (weight) {
		out.weightG = Math.round(+weight[1] * (weight[2] === 'kg' ? 1000 : 1) * 100) / 100;
		rest = s.replace(weight[0], '').replace(/^[\s;,]+|[\s;,]+$/g, '');
		if (!rest) return out;
	}
	const parts = rest.split(/\s+x\s+|\s*x\s*(?=[a-z]*\s*\d)/).map((p) => p.trim()).filter(Boolean);
	const trailing = /(mm|cm|m)\s*$/.exec(rest)?.[1];
	const found: { label: string | null; mm: number }[] = [];
	for (const p of parts) {
		const m = /^(h|height|w|width|d|depth|l|length)?\.?\s*:?\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?$/.exec(p);
		if (!m) return weight ? out : null;
		const unit = m[3] ?? trailing;
		if (!unit) return weight ? out : null;
		found.push({ label: m[1]?.charAt(0) ?? null, mm: Math.round(+m[2] * UNIT_MM[unit] * 100) / 100 });
	}
	if (!found.length || found.length > 3) return weight ? out : null;
	const labelled = found.filter((f) => f.label);
	if (labelled.length && labelled.length !== found.length) return weight ? out : null;
	if (!labelled.length) {
		[out.heightMm, out.widthMm, out.depthMm] = found.map((f) => f.mm);
		if (out.widthMm === undefined) delete out.widthMm;
		if (out.depthMm === undefined) delete out.depthMm;
		return out;
	}
	const by = new Map(found.map((f) => [f.label!, f.mm]));
	if (by.size !== found.length) return weight ? out : null;
	if (by.has('h')) out.heightMm = by.get('h');
	if (by.has('l')) {
		out.widthMm = by.get('l');
		const depth = by.get('d') ?? by.get('w');
		if (depth !== undefined) out.depthMm = depth;
		if (by.has('d') && by.has('w')) return weight ? { weightG: out.weightG } : null;
	} else {
		if (by.has('w')) out.widthMm = by.get('w');
		if (by.has('d')) out.depthMm = by.get('d');
	}
	return out;
}

/** A money amount from text such as "$1,250.00" or "NZD 300", or null. */
export function parseAmount(text: string): number | null {
	const s = text.replace(/[A-Za-z$€£¥\s,]/g, '');
	if (!/^\d+(\.\d+)?$/.test(s)) return null;
	return Number(s);
}

/** Our valuation type for an eHive valuation type. */
export function valuationType(text: string): 'insurance' | 'market' | 'replacement' | 'other' {
	const s = text.toLowerCase();
	if (s.includes('insur')) return 'insurance';
	if (s.includes('replace')) return 'replacement';
	if (/market|apprais|purchase|acqui|sale/.test(s)) return 'market';
	return 'other';
}

/** Public, private, or null when an eHive "published" value is not recognised. */
export function publishedValue(text: string): 'public' | 'private' | null {
	const s = text.trim().toLowerCase();
	if (['yes', 'y', 'true', '1', 'public', 'published', 'publish'].includes(s)) return 'public';
	if (['no', 'n', 'false', '0', 'private', 'draft', 'unpublished', 'account users only'].includes(s)) return 'private';
	return null;
}

/**
 * Our rights statement label for an eHive rights type, or null when it is not one of eHive's
 * eleven types. The Creative Commons statements are the 4.0 ones seeded at install.
 */
export function rightsLabel(text: string): string | null {
	const s = text.toLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
	if (!s) return null;
	const code = /\((cc[-a-z]*|pd|cc0|unknown|orphaned|all rights reserved)\)/.exec(s)?.[1] ?? s;
	const cc = code.replace(/^creative commons\s*-?\s*/, 'cc-').replace(/\s*-\s*/g, '-');
	if (/^(pd|public domain)/.test(code)) return 'Public Domain Mark';
	if (/cc0|no rights reserved/.test(code)) return 'No rights reserved (CC0)';
	if (/unknown|orphan/.test(code)) return 'Copyright undetermined';
	if (/all rights reserved/.test(code)) return 'All rights reserved';
	const parts = new Set(cc.split(/[-\s]+/));
	const has = (x: string) => parts.has(x) || cc.includes(x === 'by' ? 'attribution' : x === 'nc' ? 'non-commercial' : x === 'nd' ? 'no derivatives' : 'share alike');
	if (!(parts.has('cc') || cc.startsWith('cc'))) return null;
	if (!has('by')) return null;
	const nc = has('nc');
	const sa = has('sa');
	const nd = has('nd');
	const name = ['Attribution', nc ? 'NonCommercial' : null, nd ? 'NoDerivatives' : sa ? 'ShareAlike' : null].filter(Boolean).join('-');
	return `Creative Commons ${name} 4.0`;
}

// ---------------------------------------------------------------------------
// Converting rows
// ---------------------------------------------------------------------------

/** Choices on the Options step. */
export interface EhiveOptions {
	delimiter: EhiveDelimiter;
	/** match: follow the Published column; private or public: every record. */
	visibility: 'match' | 'private' | 'public';
	/** Restricted reason label used when the Restriction column has a value. */
	restrictedReason: string;
	deaccessioned: 'skip' | 'include';
	/** On re-runs: eHive values win, or only empty fields are filled. */
	rerun: 'ehive' | 'fill';
}

/** Starting options (the Team, 11 December 2026: eHive wins on re-runs). */
export const DEFAULT_EHIVE_OPTIONS: EhiveOptions = { delimiter: 'pipe', visibility: 'match', restrictedReason: '', deaccessioned: 'skip', rerun: 'ehive' };

/** Key used for rows whose location cell is empty. */
export const BLANK_LOCATION = '(blank)';

/** What the converter needs to know about the collection. */
export interface ConvertContext {
	/** Data type of every user field the mapping may send values to, by code. */
	userFieldTypes: Map<string, string>;
	/** Code of the eHive record id user field, when one is mapped. */
	ehiveIdCode: string | null;
}

/** One converted row. */
export interface ConvertedRow {
	/** Row number in the report (the heading is row 1). */
	row: number;
	accession: string | null;
	ehiveId: string | null;
	/** Our rights statement label for this record's images, if the report gave one. */
	rights: string | null;
	/** Location value as written in eHive (BLANK_LOCATION when empty). */
	locationValue: string;
	object: Record<string, unknown>;
}

/** A note about one row. */
export interface ConvertNote {
	row: number;
	field: string;
	message: string;
}

/** The converter's result: objects for the JSON import, plus what was skipped and why. */
export interface ConvertResult {
	rows: ConvertedRow[];
	skipped: ConvertNote[];
	warnings: ConvertNote[];
}

const line = (label: string, value: string) => `${label}: ${value}`;

/**
 * Turn eHive report rows into version 1 objects JSON records. Pure: database lookups (matching
 * existing objects, story ids, the re-run policy) happen in the server module afterwards.
 */
export function convertEhiveRows(
	rows: Record<string, string>[],
	columns: Record<string, EhiveTarget>,
	locations: Record<string, string>,
	options: EhiveOptions,
	ctx: ConvertContext
): ConvertResult {
	const out: ConvertedRow[] = [];
	const skipped: ConvertNote[] = [];
	const warnings: ConvertNote[] = [];
	const by = new Map<string, string[]>();
	for (const [h, t] of Object.entries(columns)) {
		if (!t || t === 'skip' || t.startsWith('new:')) continue;
		by.set(t, [...(by.get(t) ?? []), h]);
	}
	const one = (r: Record<string, string>, t: string) => {
		const h = by.get(t)?.[0];
		return h ? (r[h] ?? '').trim() : '';
	};
	const many = (r: Record<string, string>, t: string) =>
		(by.get(t) ?? []).map((h) => ({ h, v: (r[h] ?? '').trim() })).filter((x) => x.v);
	const split = (v: string) => splitRepeating(v, options.delimiter);
	// Notes and stories name a column by its eHive label, whether the report used labels or Field IDs.
	const lab = (h: string) => recogniseColumn(h)?.label ?? h;
	const joinLines = (r: Record<string, string>, t: string) => {
		const items = many(r, t);
		if (items.length === 1 && (by.get(t)?.length ?? 0) === 1) return items[0].v;
		return items.map((x) => line(lab(x.h), x.v)).join('\n');
	};

	rows.forEach((r, i) => {
		const row = i + 2;
		const warn = (field: string, message: string) => warnings.push({ row, field, message });
		const accession = one(r, 'accessionNumber') || null;
		const ehiveId = one(r, 'ehiveId') || null;
		const deacc = many(r, 'deaccession');
		if (deacc.length && options.deaccessioned === 'skip') {
			skipped.push({ row, field: deacc[0].h, message: `${accession ?? 'This record'} is deaccessioned in eHive (${deacc[0].h}: ${deacc[0].v}), so it is left out.` });
			return;
		}
		if (!accession && !ehiveId && !Object.values(r).some((v) => v.trim())) return;
		const obj: Record<string, unknown> = {};
		const notes: string[] = [];
		if (accession) obj.accessionNumber = accession;

		// Title, with a fallback so a record never comes in without one.
		let title = one(r, 'title');
		if (!title) {
			const type = one(r, 'objectType');
			title = [type || 'Untitled', accession].filter(Boolean).join(' ');
			warn('title', `No title in eHive, so it is called "${title}".`);
		}
		obj.title = title;
		const description = one(r, 'description') || one(r, 'descriptionFallback');
		if (description) obj.description = description;
		if (one(r, 'description') && one(r, 'descriptionFallback')) {
			const h = by.get('descriptionFallback')![0];
			notes.push(line(lab(h), one(r, 'descriptionFallback')));
		}
		for (const [t, key] of [
			['objectType', 'objectType'],
			['inscription', 'inscription'],
			['creditLine', 'creditLine']
		] as const) {
			const v = t === 'objectType' ? split(one(r, t))[0] ?? '' : one(r, t);
			if (v) obj[key] = v;
		}
		const tags = split(one(r, 'tags'));
		if (tags.length) obj.tags = tags;
		const materials = split(one(r, 'materials'));
		if (materials.length) {
			// eHive suggests thesaurus paths such as "organic, processed material, textile, silk": keep the last term.
			const terms = [...new Set(materials.map((m) => (options.delimiter !== 'comma' && m.split(',').length > 2 ? m.split(',').pop()!.trim() : m)))];
			obj.materials = terms;
			if (terms.join('|') !== materials.join('|')) notes.push(line(lab(by.get('materials')![0]), materials.join('; ')));
		}
		const hazards = [...new Set(split(one(r, 'hazards')))];
		if (hazards.length) obj.hazards = hazards;
		const hazardNote = joinLines(r, 'hazardNote');
		if (hazardNote) obj.hazardNote = hazardNote;
		const collection = one(r, 'collection');
		if (collection) obj.collection = { name: split(collection)[0] ?? collection };

		// Makers with their roles, paired by position.
		const pair = (names: string[], roles: string[]) => names.map((n, k) => (roles[k] ? `${n} (${roles[k]})` : n));
		const makers = [...pair(split(one(r, 'maker')), split(one(r, 'makerRole'))), ...pair(split(one(r, 'otherMaker')), split(one(r, 'otherMakerRole')))];
		if (makers.length) obj.maker = makers.join('; ');

		const dateMade = one(r, 'dateMade');
		if (dateMade) {
			obj.dateMade = dateMade;
			const y = parseYears(dateMade);
			if (y) Object.assign(obj, { yearFrom: y.from, yearTo: y.to });
			else warn(by.get('dateMade')![0], `"${dateMade}" does not give a clear year, so only the text is kept.`);
		}

		// Measurements: the text always goes to the note; sizes only when they are clear.
		const dims: Record<string, unknown> = {};
		const meas = one(r, 'measurements');
		const dimNotes = [meas, ...many(r, 'dimensionsNote').map((x) => (by.get('dimensionsNote')!.length > 1 ? line(lab(x.h), x.v) : x.v))].filter(Boolean);
		if (dimNotes.length) dims.note = dimNotes.join('\n');
		if (meas) {
			const first = split(meas)[0] ?? meas;
			const p = parseMeasurements(first);
			if (p && Object.keys(p).length) Object.assign(dims, p);
			else warn(by.get('measurements')![0], `"${first}" could not be read as sizes, so it is kept in the dimensions note.`);
			if (split(meas).length > 1) warn(by.get('measurements')![0], 'There are several measurements; only the first is read as sizes.');
		}
		if (Object.keys(dims).length) obj.dimensions = dims;

		// Location by the mapping chosen on the Locations step.
		const locationValue = one(r, 'location') || BLANK_LOCATION;
		const code = locations[locationValue];
		if (code) obj.location = { code };

		// Condition: the first entry, the rest kept in the note.
		const condLabels = split(one(r, 'conditionLabel'));
		const condDates = split(one(r, 'conditionDate'));
		const condition: Record<string, unknown> = {};
		if (condLabels[0]) condition.label = condLabels[0];
		const condNote = [...(condLabels.length > 1 ? [line('Earlier conditions', condLabels.slice(1).join('; '))] : []), joinLines(r, 'conditionNote')].filter(Boolean).join('\n');
		if (condNote) condition.note = condNote;
		if (condDates[0]) {
			const d = parseFullDate(condDates[0]);
			if (d) condition.date = d;
			else {
				warn(by.get('conditionDate')![0], `"${condDates[0]}" is not a full date, so it is added to the condition note.`);
				condition.note = [condition.note, line('Condition date', condDates[0])].filter(Boolean).join('\n');
			}
		}
		if (Object.keys(condition).length) obj.condition = condition;

		// Acquisition.
		const acquisition: Record<string, unknown> = {};
		const accDate = one(r, 'acquisitionDate');
		if (accDate) {
			const d = parseFullDate(accDate);
			if (d) acquisition.date = d;
			else {
				warn(by.get('acquisitionDate')![0], `"${accDate}" is not a full date, so it is added to the acquisition note.`);
				acquisition.note = line(lab(by.get('acquisitionDate')![0]), accDate);
			}
		}
		const acqNote = joinLines(r, 'acquisitionNote');
		if (acqNote) acquisition.note = [acquisition.note, acqNote].filter(Boolean).join('\n');
		if (Object.keys(acquisition).length) obj.acquisition = acquisition;

		// Valuations, paired by position across the valuation columns.
		const amounts = split(one(r, 'valuationAmount'));
		if (amounts.length) {
			const dates = split(one(r, 'valuationDate'));
			const types = split(one(r, 'valuationType'));
			const valuers = split(one(r, 'valuationValuer'));
			const vNotes = many(r, 'valuationNotes').map((x) => ({ h: x.h, parts: split(x.v) }));
			const vals: Record<string, unknown>[] = [];
			amounts.forEach((a, k) => {
				const amount = parseAmount(a);
				const valuedOn = dates[k] ? parseFullDate(dates[k]) : null;
				if (amount === null) return warn(by.get('valuationAmount')![0], `"${a}" is not an amount, so that valuation is left out.`);
				if (!valuedOn) return warn(by.get('valuationDate')?.[0] ?? 'Valuation date', `The valuation of ${a} has no full date${dates[k] ? ` ("${dates[k]}")` : ''}, so it is left out.`);
				const v: Record<string, unknown> = { amount, valuedOn, type: valuationType(types[k] ?? '') };
				if (valuers[k]) v.valuer = valuers[k];
				const n = [types[k] && valuationType(types[k]) === 'other' ? line('Type', types[k]) : null, ...vNotes.map((x) => (x.parts[k] ? line(lab(x.h), x.parts[k]) : null))].filter(Boolean).join('\n');
				if (n) v.notes = n;
				vals.push(v);
			});
			if (vals.length) obj.valuations = vals;
		}

		// Visibility.
		let visibility: 'public' | 'private' | 'restricted' | null = null;
		if (options.visibility === 'public' || options.visibility === 'private') visibility = options.visibility;
		else if (by.has('published')) {
			const p = one(r, 'published');
			visibility = p ? publishedValue(p) : 'private';
			if (p && !visibility) {
				visibility = 'private';
				warn(by.get('published')![0], `"${p}" is not Yes or No, so the record comes in as Private.`);
			}
		}
		const restriction = one(r, 'restriction');
		if (restriction) {
			if (options.restrictedReason) {
				visibility = 'restricted';
				obj.restrictedReason = options.restrictedReason;
				obj.restrictedNote = restriction;
			} else {
				visibility = 'private';
				notes.push(line(lab(by.get('restriction')![0]), restriction));
				warn(by.get('restriction')![0], 'The record has a restriction in eHive; choose a Restricted reason on the Options step to bring it in as Restricted. It comes in as Private.');
			}
		}
		if (visibility) obj.visibility = visibility;

		// Stories.
		const stories: Record<string, unknown>[] = [];
		for (const [t, s] of Object.entries(EHIVE_STORIES)) {
			const items = many(r, t);
			if (!items.length) continue;
			const markdown = items.length === 1 && by.get(t)!.length === 1 ? items[0].v : items.map((x) => `**${lab(x.h)}:** ${x.v}`).join('\n\n');
			stories.push({ title: s.title, markdown, visibility: s.followsRecord && visibility === 'public' ? 'public' : 'private' });
		}
		if (stories.length) obj.stories = stories;

		// User fields.
		const uf: Record<string, unknown> = {};
		for (const [t, heads] of by) {
			if (!t.startsWith('uf:')) continue;
			const code = t.slice(3);
			const type = ctx.userFieldTypes.get(code);
			const items = heads.map((h) => ({ h, v: (r[h] ?? '').trim() })).filter((x) => x.v);
			if (!items.length || !type) continue;
			const text = items.length === 1 && heads.length === 1 ? items[0].v : items.map((x) => line(lab(x.h), x.v)).join('\n');
			if (type === 'number') {
				const n = parseAmount(text);
				if (n !== null) uf[code] = n;
				else {
					notes.push(line(lab(heads[0]), text));
					warn(heads[0], `"${text}" is not a number, so it is added to the staff notes.`);
				}
			} else if (type === 'date') {
				const d = parseFullDate(text);
				if (d) uf[code] = d;
				else {
					notes.push(line(lab(heads[0]), text));
					warn(heads[0], `"${text}" is not a full date, so it is added to the staff notes.`);
				}
			} else if (type === 'boolean') {
				const p = publishedValue(text);
				if (p) uf[code] = p === 'public' ? true : null;
				else notes.push(line(lab(heads[0]), text));
			} else uf[code] = type === 'text' ? text.replace(/\s*\n\s*/g, '; ') : text;
		}
		if (ctx.ehiveIdCode && ehiveId) uf[ctx.ehiveIdCode] = ehiveId;
		if (Object.keys(uf).length) obj.userFields = uf;

		// Staff notes collect every column sent there, as "Label: value" lines.
		const staff = many(r, 'notes').map((x) => line(lab(x.h), x.v));
		const allNotes = [...staff, ...notes];
		if (allNotes.length) obj.notes = allNotes.join('\n');

		const rights = one(r, 'rights');
		let rightsName: string | null = null;
		if (rights) {
			rightsName = rightsLabel(rights);
			if (!rightsName) warn(by.get('rights')![0], `"${rights}" is not an eHive rights type we know, so images use the default rights statement.`);
		}
		out.push({ row, accession, ehiveId, rights: rightsName, locationValue, object: obj });
	});
	return { rows: out, skipped, warnings };
}

/** Distinct location values in the report (BLANK_LOCATION for empty cells) with how many records have each. */
export function locationValues(rows: Record<string, string>[], header: string | null): { value: string; count: number }[] {
	const counts = new Map<string, number>();
	for (const r of rows) {
		const v = (header ? (r[header] ?? '') : '').trim() || BLANK_LOCATION;
		counts.set(v, (counts.get(v) ?? 0) + 1);
	}
	return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value, undefined, { numeric: true }));
}

/**
 * Keep only what fills an empty field (the "Only fill empty fields" re-run policy). `current` is
 * the object's record as Export JSON writes it. Stories and valuations already there are kept;
 * new ones are still added.
 */
export function onlyFillEmpty(next: Record<string, unknown>, current: Record<string, unknown>): Record<string, unknown> {
	const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(next)) {
		if (k === 'accessionNumber' || k === 'number') {
			out[k] = v;
			continue;
		}
		const cur = current[k];
		if (k === 'stories' || k === 'valuations') {
			out[k] = v;
			continue;
		}
		if (v && typeof v === 'object' && !Array.isArray(v)) {
			if (k === 'location' || k === 'collection') {
				if (empty(cur) || (k === 'location' && !(cur as Record<string, unknown>)?.code)) out[k] = v;
				continue;
			}
			const sub: Record<string, unknown> = {};
			for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) if (empty((cur as Record<string, unknown> | null)?.[sk])) sub[sk] = sv;
			if (Object.keys(sub).length) out[k] = sub;
			continue;
		}
		if (empty(cur)) out[k] = v;
	}
	return out;
}
