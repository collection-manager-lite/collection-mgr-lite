/**
 * User fields: extra fields an Admin adds in Settings, User fields, with no
 * fixed limit (the Team, 10 December 2026). This module is the shared, pure
 * part used by the browser and the server: the data types, the record types
 * and page sections a field can be placed in, and how a value is checked,
 * stored and shown.
 *
 * Logic: each field definition lives in the `user_field` table and has a
 * permanent code (UF-0001) made by the database from its id. Values live in
 * a `user_fields` jsonb column on the record, keyed by that code, so adding
 * a field never changes the schema and renaming a field never breaks a CSV,
 * JSON file or API client. Values are stored as JSON types: strings for
 * text, long text, dates (YYYY-MM-DD), pick list choices and links; numbers
 * for numbers; true for a ticked Yes/No (no tick is not stored). An empty
 * value is never stored.
 *
 * Links: docs/adr/0017-user-fields-in-jsonb.md, plans/data-model.md.
 */

/** The kinds of value a user field can hold. */
export const USER_FIELD_TYPES = ['text', 'longtext', 'number', 'date', 'boolean', 'choice', 'link'] as const;
export type UserFieldType = (typeof USER_FIELD_TYPES)[number];

/** Names shown to Admins for each data type, with a hint. */
export const USER_FIELD_TYPE_INFO: Record<UserFieldType, { label: string; hint: string }> = {
	text: { label: 'Text', hint: 'One line, up to 500 characters.' },
	longtext: { label: 'Long text', hint: 'Several lines, up to 10,000 characters.' },
	number: { label: 'Number', hint: 'A number, which may have decimals.' },
	date: { label: 'Date', hint: 'A day, picked from a calendar.' },
	boolean: { label: 'Yes/No', hint: 'A tick box.' },
	choice: { label: 'Pick list', hint: 'One choice from a list you type below.' },
	link: { label: 'Web link', hint: 'A web address starting with https:// or http://.' }
};

/** Record types a user field can be added to. Built so more (loans, contacts) can follow. */
export const USER_FIELD_RECORDS = ['object', 'collection', 'story'] as const;
export type UserFieldRecord = (typeof USER_FIELD_RECORDS)[number];

export const USER_FIELD_RECORD_LABELS: Record<UserFieldRecord, string> = {
	object: 'Objects',
	collection: 'Collections',
	story: 'Stories'
};

/** A page section a field can sit in. `id` is stored on the field; `label` is the card heading staff see. */
export interface UserFieldSection {
	id: string;
	label: string;
	hint: string;
}

/**
 * The sections of each record page, in page order. Fields placed in a
 * section show in that card on the record, in the matching part of the edit
 * form and, when shown on the website, beside the matching public facts.
 */
export const USER_FIELD_SECTIONS: Record<UserFieldRecord, UserFieldSection[]> = {
	object: [
		{ id: 'core', label: 'Core record', hint: 'With the title, maker and materials.' },
		{ id: 'size', label: 'Size', hint: 'With the measurements.' },
		{ id: 'condition', label: 'Condition', hint: 'With the condition check.' },
		{ id: 'more', label: 'More fields', hint: 'In its own card.' },
		{ id: 'entry', label: 'How it came in', hint: 'With the entry and acquisition details.' },
		{ id: 'notes', label: 'Staff notes', hint: 'With the staff notes.' }
	],
	collection: [
		{ id: 'details', label: 'Details', hint: 'With the name and description.' },
		{ id: 'more', label: 'More fields', hint: 'In its own card.' }
	],
	story: [
		{ id: 'details', label: 'Details', hint: 'With the title and storyteller.' },
		{ id: 'more', label: 'More fields', hint: 'After the story text.' }
	]
};

/** The section a new field goes in unless the Admin picks another. */
export const DEFAULT_USER_FIELD_SECTION = 'more';

/** The label of a section, or the section id when it is unknown. */
export function sectionLabel(record: UserFieldRecord, section: string): string {
	return USER_FIELD_SECTIONS[record].find((s) => s.id === section)?.label ?? section;
}

/** Whether a section id belongs to a record type. */
export function validSection(record: UserFieldRecord, section: string): boolean {
	return USER_FIELD_SECTIONS[record].some((s) => s.id === section);
}

/** A field definition as pages, imports and exports use it. */
export interface UserFieldDef {
	id: number;
	/** Permanent system id, for example UF-0001. Used as the key in JSON, CSV and the API. */
	code: string;
	recordType: UserFieldRecord;
	section: string;
	name: string;
	/** Shown under the field on the edit form. */
	description: string | null;
	dataType: UserFieldType;
	/** Pick list choices (dataType choice only). */
	choices: string[];
	required: boolean;
	showOnWebsite: boolean;
	showInApi: boolean;
	/** Admins only: hidden from Users and never published, whatever the switches say. */
	restricted: boolean;
	sortOrder: number;
	active: boolean;
	/** The old fixed slot this field came from (text1 to date2), so old CSV and JSON files still import. */
	legacyKey: string | null;
}

/** A stored value. */
export type UserFieldValue = string | number | boolean;
/** Values of one record, keyed by field code. */
export type UserFieldValues = Record<string, UserFieldValue>;

export const MAX_TEXT = 500;
export const MAX_LONGTEXT = 10000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (v: string) => DATE_RE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const YES = new Set(['yes', 'y', 'true', '1', 'on', 'ticked']);
const NO = new Set(['no', 'n', 'false', '0', 'off', '']);

/** Whether a string is a web address that is safe to link to (http or https only, so no javascript: links). */
export function safeLink(v: string): boolean {
	try {
		const u = new URL(v);
		return u.protocol === 'https:' || u.protocol === 'http:';
	} catch {
		return false;
	}
}

/**
 * Check and normalise one value for a field. Accepts what a form or CSV cell
 * sends (strings) and what a JSON file holds (typed values). Returns
 * `{ value: null }` for empty, so the caller removes the key.
 */
export function parseUserFieldValue(def: Pick<UserFieldDef, 'dataType' | 'choices' | 'name'>, raw: unknown): { value: UserFieldValue | null } | { error: string } {
	if (raw === null || raw === undefined) return { value: null };
	if (def.dataType === 'boolean') {
		// Only a tick (true) is stored; no tick and "No" both mean not ticked, so every record does not carry a false.
		if (typeof raw === 'boolean') return { value: raw ? true : null };
		const s = String(raw).trim().toLowerCase();
		if (YES.has(s)) return { value: true };
		if (NO.has(s)) return { value: null };
		return { error: `"${String(raw)}" is not Yes or No.` };
	}
	if (typeof raw === 'object') return { error: `${def.name} needs a single value.` };
	const s = String(raw).trim();
	if (!s) return { value: null };
	switch (def.dataType) {
		case 'text':
			if (s.length > MAX_TEXT) return { error: `Too long (${MAX_TEXT} characters at most).` };
			return { value: s };
		case 'longtext': {
			// Keep line breaks in long text; only the ends are trimmed.
			const t = String(raw).replace(/\r\n/g, '\n').trim();
			if (t.length > MAX_LONGTEXT) return { error: `Too long (${MAX_LONGTEXT} characters at most).` };
			return { value: t };
		}
		case 'number': {
			const n = typeof raw === 'number' ? raw : Number(s.replace(/,/g, ''));
			if (!Number.isFinite(n)) return { error: `"${s}" is not a number.` };
			return { value: n };
		}
		case 'date':
			if (!validDate(s)) return { error: `"${s}" is not a date in the form YYYY-MM-DD.` };
			return { value: s };
		case 'choice': {
			const hit = def.choices.find((c) => c.toLowerCase() === s.toLowerCase());
			if (!hit) return { error: `"${s}" is not one of the choices (${def.choices.join(', ') || 'none set'}).` };
			return { value: hit };
		}
		case 'link':
			if (s.length > 2000) return { error: 'The web address is too long.' };
			if (!safeLink(s)) return { error: `"${s}" is not a web address starting with https:// or http://.` };
			return { value: s };
	}
}

/**
 * The value as a person reads it: dates in the chosen date format, Yes or No
 * for tick boxes (no tick reads as No). `formatDay` is passed in so this module stays free of settings.
 */
export function displayUserFieldValue(def: Pick<UserFieldDef, 'dataType'>, value: UserFieldValue | null | undefined, formatDay: (v: string) => string): string {
	if (def.dataType === 'boolean') return value === true ? 'Yes' : 'No';
	if (value === null || value === undefined || value === '') return '';
	if (def.dataType === 'date') return formatDay(String(value));
	return String(value);
}

/** The value as plain text for a CSV cell (dates stay YYYY-MM-DD so the file imports again). */
export function csvUserFieldValue(def: Pick<UserFieldDef, 'dataType'>, value: UserFieldValue | null | undefined): string {
	if (def.dataType === 'boolean') return value === true ? 'Yes' : '';
	if (value === null || value === undefined) return '';
	return String(value);
}

/**
 * Apply new values on top of the stored ones. Only codes in `next` change, so
 * fields the person could not see (restricted ones for a User, or retired
 * ones) keep their values. Keys come out sorted so comparisons are stable.
 */
export function mergeUserFieldValues(current: UserFieldValues | null | undefined, next: Record<string, UserFieldValue | null>): UserFieldValues {
	const out: UserFieldValues = { ...(current ?? {}) };
	for (const [k, v] of Object.entries(next)) {
		if (v === null || v === '') delete out[k];
		else out[k] = v;
	}
	return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

/** Per field changes between two sets of values, for the change history ("userFields.UF-0001"). */
export function userFieldChanges(before: UserFieldValues | null | undefined, after: UserFieldValues | null | undefined): Record<string, { before: unknown; after: unknown }> {
	const out: Record<string, { before: unknown; after: unknown }> = {};
	const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
	for (const k of [...keys].sort()) {
		const b = before?.[k] ?? null;
		const a = after?.[k] ?? null;
		if (b !== a) out[`userFields.${k}`] = { before: b, after: a };
	}
	return out;
}

/** Fields a person may see: Users never see restricted fields; retired fields are left out unless asked for. */
export function visibleUserFields<T extends Pick<UserFieldDef, 'restricted' | 'active'>>(defs: T[], isAdmin: boolean, includeRetired = false): T[] {
	return defs.filter((d) => (includeRetired || d.active) && (isAdmin || !d.restricted));
}

/** Fields of one record type in one section, in order. */
export function fieldsInSection<T extends Pick<UserFieldDef, 'recordType' | 'section' | 'sortOrder' | 'name'>>(defs: T[], record: UserFieldRecord, section: string): T[] {
	return defs.filter((d) => d.recordType === record && d.section === section).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/**
 * Read the user fields from a submitted form. Inputs are named `uf:<code>`
 * (a tick box sends "on" or nothing). Only the given fields are read, so a
 * form never touches a field it did not show. Returns the values to merge and
 * any problems, worded for the person.
 */
export function userFieldsFromForm(form: FormData, defs: UserFieldDef[]): { values: Record<string, UserFieldValue | null>; errors: string[] } {
	const values: Record<string, UserFieldValue | null> = {};
	const errors: string[] = [];
	for (const d of defs) {
		const key = `uf:${d.code}`;
		const raw = d.dataType === 'boolean' ? (form.get(key) === 'on' ? true : null) : (form.get(key) ?? '');
		const r = parseUserFieldValue(d, raw);
		if ('error' in r) errors.push(`${d.name}: ${r.error}`);
		else {
			if (d.required && d.dataType !== 'boolean' && r.value === null) errors.push(`${d.name} is required.`);
			values[d.code] = r.value;
		}
	}
	return { values, errors };
}
