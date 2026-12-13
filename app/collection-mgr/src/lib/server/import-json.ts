/**
 * JSON import: the file made by Export JSON (or written by hand or another
 * system in the same format, see src/lib/object-json.schema.json) adds new
 * objects and updates existing ones.
 *
 *   - Objects are matched by object number, then by accession number. With
 *     no match an object is added: Accessioned when it has an accession
 *     number, otherwise Received (all new arrivals in one file share one
 *     receipt number). A number that is not in the collection is a problem.
 *   - Only keys in the file change anything: a missing key leaves the field
 *     alone, and null clears it. Catalogue fields, collection, location (a
 *     move, written to the location history), visibility, user fields
 *     (keyed by code; restricted ones only for an Admin; old customFields
 *     keys go to the user field that replaced them), stories and
 *     valuations can change (the Team, 2026-12-03 and 2026-12-10). Status,
 *     numbers, parts, media, attachments and history are read only, so
 *     Spectrum steps still happen through the actions on the record page.
 *   - Locations are matched by code and never created: one unknown or
 *     retired code holds back the whole file, as in CSV import. Pick list
 *     values and collections are matched by name and added if missing;
 *     contacts (new objects only) by name.
 *   - Parts go with their whole: moving an assembly, or changing its
 *     collection, does the same to its parts unless the file lists them.
 *   - Everything happens in one transaction, and the values each change
 *     replaced are kept on the batch so Undo can put them back. Nothing is
 *     ever physically deleted: Undo marks added objects Deleted and retires
 *     added stories and valuations.
 *
 * TODO(debt): This module is large and getting hard to review; split it by concern when next touched (docs/SECURITY-REVIEW.md, Technical debt 6).
 */
import Ajv2020 from 'ajv/dist/2020.js';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import jsonSchema from '#lib/object-json.schema.json';
import { accessionSortKey, formatSequenceNumber, normaliseLocationCode } from '#lib/numbering.ts';
import { todayIn } from '#lib/format.ts';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { catalogueRecord, JSON_FORMAT, JSON_VERSION, loadLookups, type Lookups } from './object-json';
import { getSettings } from './settings';
import { mergeUserFieldValues, parseUserFieldValue, userFieldChanges, type UserFieldDef, type UserFieldValue, type UserFieldValues } from '#lib/user-fields.ts';

export const MAX_JSON_OBJECTS = 5000;
export const MAX_JSON_MB = 50;

const o = schema.object;
type ObjectRow = typeof o.$inferSelect;
export type StoryRow = typeof schema.story.$inferSelect;
type ValuationRow = typeof schema.valuation.$inferSelect;
type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];
export type Json = Record<string, unknown>;
export type LookupList = 'object_type' | 'material' | 'condition' | 'restricted_reason' | 'entry_reason' | 'acquisition_method' | 'hazard';

/** Thrown when a JSON import file cannot be read or used; routes show its message to the person. */
export class JsonImportError extends Error {}

// ---------------------------------------------------------------------------
// Reading the file
// ---------------------------------------------------------------------------

let validator: ReturnType<Ajv2020['compile']> | null = null;
function validate(doc: unknown) {
	if (!validator) validator = new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(jsonSchema);
	const ok = validator(doc);
	return ok ? [] : (validator.errors ?? []);
}

/** "objects/3/dimensions/heightMm" > "Object 4, dimensions.heightMm". */
function wherePath(path: string) {
	const m = /^\/objects\/(\d+)(?:\/(.*))?$/.exec(path);
	if (!m) return path ? path.slice(1).replaceAll('/', '.') : 'the file';
	return `Object ${Number(m[1]) + 1}${m[2] ? `, ${m[2].replaceAll('/', '.')}` : ''}`;
}

/** Parse and check a JSON objects file. Throws with readable messages when it does not match the format. */
export function readObjectsFile(text: string): Json[] {
	let doc: unknown;
	try {
		doc = JSON.parse(text.replace(/^﻿/, ''));
	} catch (e) {
		throw new JsonImportError(`The file is not valid JSON (${(e as Error).message}).`);
	}
	const d = doc as Json | null;
	if (!d || typeof d !== 'object' || d.format !== JSON_FORMAT)
		throw new JsonImportError(`This is not a Collection Manager Lite objects file. It needs "format": "${JSON_FORMAT}" (made by Export JSON on the Objects page).`);
	if (d.version !== JSON_VERSION) throw new JsonImportError(`This file is version ${String(d.version)} of the format; this app reads version ${JSON_VERSION}.`);
	const errors = validate(doc);
	if (errors.length) {
		const lines = errors.slice(0, 10).map((e) => {
			const extra = e.keyword === 'additionalProperties' ? ` (${String((e.params as { additionalProperty: string }).additionalProperty)})` : e.keyword === 'enum' ? `: ${(e.params as { allowedValues: unknown[] }).allowedValues.map(String).join(', ')}` : '';
			return `${wherePath(e.instancePath)} ${e.message}${extra}`;
		});
		throw new JsonImportError(`The file does not match the format: ${lines.join('; ')}${errors.length > 10 ? `; and ${errors.length - 10} more` : ''}.`);
	}
	const objects = d.objects as Json[];
	if (!objects.length) throw new JsonImportError('The file has no objects.');
	if (objects.length > MAX_JSON_OBJECTS) throw new JsonImportError(`The file has ${objects.length} objects. Import at most ${MAX_JSON_OBJECTS} at a time: filter the Objects list before exporting, or split the file.`);
	return objects;
}

// ---------------------------------------------------------------------------
// Planning (pure, so the dry run and the import agree)
// ---------------------------------------------------------------------------

type Kind = 'title' | 'text' | 'int' | 'num' | 'date' | 'bool' | 'tags' | 'visibility' | 'group' | { lookup: LookupList } | { lookups: LookupList };

/** What an import may change on an object: path in the file, column, kind. */
const FIELDS: [string, keyof ObjectRow, Kind][] = [
	['title', 'title', 'title'],
	['description', 'description', 'text'],
	['objectType', 'objectTypeId', { lookup: 'object_type' }],
	['materials', 'materialIds', { lookups: 'material' }],
	['tags', 'subjectTags', 'tags'],
	['maker', 'maker', 'text'],
	['dateMade', 'dateMade', 'text'],
	['yearFrom', 'dateMadeFrom', 'int'],
	['yearTo', 'dateMadeTo', 'int'],
	['dimensions.heightMm', 'heightMm', 'num'],
	['dimensions.widthMm', 'widthMm', 'num'],
	['dimensions.depthMm', 'depthMm', 'num'],
	['dimensions.weightG', 'weightG', 'num'],
	['dimensions.note', 'dimensionsNote', 'text'],
	['creditLine', 'creditLine', 'text'],
	['inscription', 'inscription', 'text'],
	['notes', 'notes', 'text'],
	['condition.label', 'conditionId', { lookup: 'condition' }],
	['condition.note', 'conditionNote', 'text'],
	['condition.date', 'conditionDate', 'date'],
	['hazards', 'hazardIds', { lookups: 'hazard' }],
	['hazardNote', 'hazardNote', 'text'],
	['collection', 'collectionGroupId', 'group'],
	['visibility', 'visibility', 'visibility'],
	['restrictedReason', 'restrictedReasonId', { lookup: 'restricted_reason' }],
	['restrictedNote', 'restrictedNote', 'text'],
	['entry.reason', 'entryReasonId', { lookup: 'entry_reason' }],
	['entry.note', 'entryNote', 'text'],
	['acquisition.method', 'acquisitionMethodId', { lookup: 'acquisition_method' }],
	['acquisition.date', 'acquisitionDate', 'date'],
	['acquisition.note', 'acquisitionNote', 'text'],
	['acquisition.titleTransferred', 'titleTransferred', 'bool']
];

/** A value to look up (and add if missing) when the import runs. */
export type Ref = { ref: 'lookup'; list: LookupList; label: string } | { ref: 'lookups'; list: LookupList; labels: string[] } | { ref: 'group'; name: string } | { ref: 'party'; name: string };
const isRef = (v: unknown): v is Ref => !!v && typeof v === 'object' && 'ref' in (v as object);

export interface Problem {
	row: number;
	field: string;
	message: string;
}

export interface StoryOp {
	id: number | null;
	set: Record<string, unknown>;
}
export interface ValuationOp {
	id: number | null;
	set: Record<string, unknown>;
}

export interface PlanItem {
	row: number;
	action: 'add' | 'update' | 'unchanged';
	id: number | null;
	number: string | null;
	title: string;
	/** Paths in the file that change something, for the preview. */
	changes: string[];
	/** Column values (or Refs) to save. */
	set: Record<string, unknown>;
	moveTo: number | null;
	stories: StoryOp[];
	valuations: ValuationOp[];
	/** New objects only. */
	add?: { accessionNumber: string | null; entryDate: string; entrySource: string | null; acquisitionSource: string | null };
}

export interface PartFollow {
	id: number;
	number: string;
	from: number;
	moveTo: number | null;
	group?: Ref | null;
}

export interface PlanContext {
	today: string;
	currency: string;
	defaultVisibility: 'public' | 'private' | 'restricted';
	onLoanLocationId: number | null;
	/** Upper case code > location. */
	locations: Map<string, { id: number; active: boolean }>;
	byNumber: Map<string, ObjectRow>;
	/** Lower case accession number > object. */
	byAccession: Map<string, ObjectRow>;
	L: Lookups;
	stories: Map<number, StoryRow[]>;
	valuations: Map<number, ValuationRow[]>;
	/** Parent id > parts (not Deleted). */
	parts: Map<number, Pick<ObjectRow, 'id' | 'objectNumber' | 'status' | 'currentLocationId' | 'collectionGroupId'>[]>;
}

export interface Plan {
	items: PlanItem[];
	follows: PartFollow[];
	problems: Problem[];
	warnings: Problem[];
	unknownLocations: { row: number; code: string; retired: boolean }[];
	/** Pick list values and collections that will be added. */
	newValues: string[];
	counts: { add: number; update: number; unchanged: number };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (v: string) => DATE_RE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

function get(obj: Json, path: string): { present: boolean; value: unknown } {
	let cur: unknown = obj;
	for (const k of path.split('.')) {
		if (!cur || typeof cur !== 'object' || !(k in (cur as Json))) return { present: false, value: undefined };
		cur = (cur as Json)[k];
	}
	return { present: true, value: cur };
}

const LIST_NAMES: Record<LookupList, string> = {
	object_type: 'Object type',
	material: 'Material',
	condition: 'Condition',
	restricted_reason: 'Restricted reason',
	entry_reason: 'Entry reason',
	acquisition_method: 'Acquisition method',
	hazard: 'Hazard type'
};

/**
 * Check user field values from a file against the fields a person may change.
 * `input` holds [code, path in the file, raw value]. Unknown or hidden codes
 * and retired fields are warnings (left out); a value of the wrong kind is a
 * problem. Returns only the values that differ from `current`; null clears.
 */
export function planUserFields(
	input: [string, string, unknown][],
	defs: UserFieldDef[],
	current: UserFieldValues,
	records: string,
	problem: (field: string, message: string) => void,
	warn: (field: string, message: string) => void
): Record<string, UserFieldValue | null> {
	const changes: Record<string, UserFieldValue | null> = {};
	for (const [code, path, raw] of input) {
		const def = defs.find((f) => f.code === code);
		if (!def) {
			if (raw !== null && raw !== '') warn(path, `${code} is not a user field you can change on ${records}, so it is left out.`);
			continue;
		}
		const parsed = parseUserFieldValue(def, raw);
		if ('error' in parsed) {
			problem(path, `${def.name}: ${parsed.error}`);
			continue;
		}
		if ((current[code] ?? null) === parsed.value) continue;
		if (!def.active) {
			warn(path, `${def.name} (${code}) is retired, so it is left as it is. Restore it in Settings, User fields to change it.`);
			continue;
		}
		changes[code] = parsed.value;
	}
	return changes;
}

/**
 * The columns a story in a file would change: on an existing story only what
 * differs, on a new one everything given. Shared by Import JSON and the
 * stories file import, so both treat stories the same way.
 */
export function storyChanges(
	st: Json,
	existing: StoryRow | undefined,
	L: Lookups,
	lookupRef: (list: LookupList, label: string) => number | Ref,
	problem: (field: string, message: string) => void,
	warn: (field: string, message: string) => void = () => {}
) {
	const set: Record<string, unknown> = {};
	const text = (k: string, col: keyof StoryRow) => {
		if (!(k in st)) return;
		const v = typeof st[k] === 'string' && (st[k] as string).trim() ? (st[k] as string).trim() : null;
		if (!existing || (existing[col] ?? null) !== v) set[col] = v;
	};
	if ('title' in st) {
		const t = String(st.title ?? '').trim();
		if (!t) problem('title', 'Give the story a title.');
		else if (!existing || existing.title !== t) set.title = t;
	} else if (!existing) problem('title', 'A new story needs a title.');
	text('storyteller', 'storyteller');
	text('sourceNote', 'sourceNote');
	if ('markdown' in st) {
		const body = String(st.markdown ?? '');
		if (!existing || existing.body !== body) set.body = body;
	}
	if ('sortOrder' in st && (!existing || existing.sortOrder !== st.sortOrder)) set.sortOrder = st.sortOrder;
	if ('visibility' in st && (!existing || existing.visibility !== st.visibility)) set.visibility = st.visibility;
	if ('restrictedReason' in st) {
		const label = String(st.restrictedReason ?? '').trim();
		const wasLabel = existing?.restrictedReasonId ? (L.label.get(existing.restrictedReasonId) ?? '') : '';
		if (label.toLowerCase() !== wasLabel.toLowerCase()) set.restrictedReasonId = label ? lookupRef('restricted_reason', label) : null;
	}
	const sVis = (set.visibility ?? existing?.visibility ?? 'private') as string;
	const sReason = 'restrictedReasonId' in set ? set.restrictedReasonId : existing?.restrictedReasonId;
	if (sVis === 'restricted' && !sReason) problem('restrictedReason', 'Choose a reason for a Restricted story.');
	if (sVis !== 'restricted' && sReason) set.restrictedReasonId = null;
	if (st.userFields && typeof st.userFields === 'object') {
		const current = (existing?.userFields ?? {}) as UserFieldValues;
		const input = Object.entries(st.userFields as Json).map(([k, v]): [string, string, unknown] => [k, `userFields.${k}`, v]);
		const changes = planUserFields(input, L.storyFields ?? [], current, 'stories', problem, warn);
		if (Object.keys(changes).length) set.userFields = mergeUserFieldValues(current, changes);
	}
	return set;
}

/** Work out what a file would do. Nothing is saved. */
export function planImport(objects: Json[], ctx: PlanContext): Plan {
	const problems: Problem[] = [];
	const warnings: Problem[] = [];
	const unknownLocations: Plan['unknownLocations'] = [];
	const items: PlanItem[] = [];
	const newValues = new Set<string>();
	// Labels are unique per list, not across lists, so look up by list where it matters.
	const lookupIds = new Map<string, number>();
	const groupIds = new Map<string, number>();
	for (const [id, name] of ctx.L.group) groupIds.set(name.toLowerCase(), id);
	const listOf = ctx.L.labelList ?? new Map<number, string>();
	for (const [id, label] of ctx.L.label) lookupIds.set(`${listOf.get(id) ?? ''}:${label.toLowerCase()}`, id);

	const lookupRef = (list: LookupList, label: string): number | Ref => {
		const id = lookupIds.get(`${list}:${label.toLowerCase()}`);
		if (id) return id;
		newValues.add(`${LIST_NAMES[list]}: ${label}`);
		return { ref: 'lookup', list, label };
	};
	const groupRef = (name: string): number | Ref => {
		const id = groupIds.get(name.toLowerCase());
		if (id) return id;
		newValues.add(`Collection: ${name}`);
		return { ref: 'group', name };
	};

	const seen = new Map<number, number>();
	const newAccessions = new Map<string, number>();
	const followParents: { item: PlanItem; from: number; moveTo: number | null; group: unknown; groupChanged: boolean }[] = [];

	objects.forEach((obj, i) => {
		const row = i + 1;
		const problem = (field: string, message: string) => problems.push({ row, field, message });
		const number = typeof obj.number === 'string' && obj.number.trim() ? obj.number.trim() : null;
		const accession = typeof obj.accessionNumber === 'string' && obj.accessionNumber.trim() ? obj.accessionNumber.trim() : null;
		let cur: ObjectRow | undefined;
		if (number) {
			cur = ctx.byNumber.get(number);
			if (!cur) {
				problem('number', `${number} is not in this collection. Leave the number out to add it as a new object.`);
				return;
			}
		} else if (accession) cur = ctx.byAccession.get(accession.toLowerCase());
		if (cur) {
			if (seen.has(cur.id)) {
				problem('number', `${cur.objectNumber} is already in the file at object ${seen.get(cur.id)}. List each object once.`);
				return;
			}
			seen.set(cur.id, row);
			if (number && accession && cur.accessionNumber !== accession)
				warnings.push({ row, field: 'accessionNumber', message: `Accession numbers cannot be changed by an import, so ${cur.objectNumber} keeps ${cur.accessionNumber ?? 'no accession number'}.` });
		}
		const current = cur ? (catalogueRecord(cur, ctx.L) as unknown as Json) : null;
		const item: PlanItem = { row, action: cur ? 'unchanged' : 'add', id: cur?.id ?? null, number: cur?.objectNumber ?? null, title: '', changes: [], set: {}, moveTo: null, stories: [], valuations: [] };

		// Catalogue fields
		for (const [path, col, kind] of FIELDS) {
			const { present, value } = get(obj, path);
			if (!present) continue;
			let next: unknown;
			let same: boolean;
			const was = current ? get(current, path).value : undefined;
			if (kind === 'title') {
				const t = typeof value === 'string' ? value.trim() : '';
				if (!t) {
					problem(path, 'Give the object a title.');
					continue;
				}
				next = t;
				same = was === t;
			} else if (kind === 'text') {
				next = typeof value === 'string' && value.trim() ? value.trim() : null;
				same = (was ?? null) === next;
			} else if (kind === 'int' || kind === 'num') {
				next = value === null || value === undefined ? null : Number(value);
				same = (was ?? null) === next;
			} else if (kind === 'bool') {
				next = !!value;
				same = was === next;
			} else if (kind === 'date') {
				const v = typeof value === 'string' && value ? value : null;
				if (v && !validDate(v)) {
					problem(path, `${v} is not a date. Use YYYY-MM-DD.`);
					continue;
				}
				next = v;
				same = (was ?? null) === v;
			} else if (kind === 'tags') {
				const tags = [...new Set((value as string[] | null ?? []).map((t) => t.trim()).filter(Boolean))];
				next = tags;
				same = JSON.stringify(tags) === JSON.stringify(was ?? []);
			} else if (kind === 'visibility') {
				next = value;
				same = was === value;
			} else if (kind === 'group') {
				const name = value && typeof value === 'object' ? String((value as Json).name ?? '').trim() : '';
				const wasName = was && typeof was === 'object' ? String((was as Json).name) : '';
				same = name.toLowerCase() === wasName.toLowerCase();
				next = name ? (same && cur ? cur.collectionGroupId : groupRef(name)) : null;
			} else if ('lookup' in kind) {
				const label = typeof value === 'string' ? value.trim() : '';
				same = label.toLowerCase() === String(was ?? '').toLowerCase();
				next = label ? (same && cur ? cur[col] : lookupRef(kind.lookup, label)) : null;
			} else {
				const labels = [...new Set((value as string[] | null ?? []).map((t) => t.trim()).filter(Boolean))];
				same = JSON.stringify(labels.map((l) => l.toLowerCase())) === JSON.stringify(((was as string[]) ?? []).map((l) => l.toLowerCase()));
				const ids = labels.map((l) => lookupRef(kind.lookups, l));
				next = ids.every((x) => typeof x === 'number') ? ids : { ref: 'lookups', list: kind.lookups, labels };
			}
			if (cur && same) continue;
			item.set[col] = next;
			if (cur) item.changes.push(path);
		}

		// User fields, keyed by code. Files made before user fields have customFields.text1 and so on,
		// which go to the user field that replaced that slot (legacyKey).
		const ufIn: [string, string, unknown][] = [];
		if (obj.userFields && typeof obj.userFields === 'object') for (const [k, v] of Object.entries(obj.userFields as Json)) ufIn.push([k, `userFields.${k}`, v]);
		if (obj.customFields && typeof obj.customFields === 'object')
			for (const [k, v] of Object.entries(obj.customFields as Json)) {
				const def = ctx.L.userFields.find((f) => f.legacyKey === k);
				if (def) ufIn.push([def.code, `customFields.${k}`, v]);
				else if (v !== null && v !== '') warnings.push({ row, field: `customFields.${k}`, message: `No user field took over custom field ${k}, so its value is left out.` });
			}
		if (ufIn.length) {
			const curValues = (cur?.userFields ?? {}) as UserFieldValues;
			const ufChanges = planUserFields(ufIn, ctx.L.userFields, curValues, 'objects', problem, (field, message) => warnings.push({ row, field, message }));
			if (cur) item.changes.push(...Object.keys(ufChanges).map((code) => ufIn.find(([c]) => c === code)![1]));
			if (Object.keys(ufChanges).length) item.set.userFields = mergeUserFieldValues(curValues, ufChanges);
		}

		// Rules on the result
		const after = <K extends keyof ObjectRow>(col: K): unknown => (col in item.set ? item.set[col] : cur ? cur[col] : null);
		const title = String(after('title') ?? '');
		item.title = title;
		if (!cur && !title && !problems.some((p) => p.row === row && p.field === 'title')) problem('title', 'A new object needs a title.');
		const vis = (after('visibility') as string | null) ?? ctx.defaultVisibility;
		if (vis === 'restricted' && !after('restrictedReasonId')) problem('restrictedReason', 'Choose a reason for Restricted (restrictedReason).');
		if (vis !== 'restricted' && after('restrictedReasonId')) {
			item.set.restrictedReasonId = null;
			if (cur && !item.changes.includes('restrictedReason')) item.changes.push('restrictedReason');
		}
		const from = after('dateMadeFrom') as number | null;
		const to = after('dateMadeTo') as number | null;
		if (from && to && from > to) problem('yearFrom', 'yearFrom must be the same year as or before yearTo.');

		// Location
		const code = get(obj, 'location.code');
		if (code.present) {
			const c = normaliseLocationCode(String(code.value ?? ''));
			const loc = ctx.locations.get(c);
			if (!loc || !loc.active) unknownLocations.push({ row, code: c || '(empty)', retired: !!loc });
			else if (loc.id !== cur?.currentLocationId) {
				if (ctx.onLoanLocationId && loc.id === ctx.onLoanLocationId) problem('location.code', 'Only loans move objects to the On loan location. Open the loan and press Mark as out.');
				else if (cur && ctx.onLoanLocationId && cur.currentLocationId === ctx.onLoanLocationId) problem('location.code', `${cur.objectNumber} is out on loan. Mark the loan as returned to bring it back.`);
				else {
					item.moveTo = loc.id;
					if (cur) item.changes.push('location.code');
				}
			}
		} else if (!cur) problem('location.code', 'A new object needs a location code.');

		// Stories
		const stories = (obj.stories as Json[] | undefined) ?? [];
		const curStories = cur ? (ctx.stories.get(cur.id) ?? []) : [];
		stories.forEach((st, n) => {
			const field = `stories.${n}`;
			const id = typeof st.id === 'number' ? st.id : null;
			const existing = id ? curStories.find((s) => s.id === id) : undefined;
			if (id && !existing) return problem(`${field}.id`, `Story ${id} is not a story of this object. Leave the id out to add a new story.`);
			const set = storyChanges(
				st,
				existing,
				ctx.L,
				lookupRef,
				(k, m) => problem(`${field}.${k}`, m),
				(k, m) => warnings.push({ row, field: `${field}.${k}`, message: m })
			);
			if (Object.keys(set).length) {
				item.stories.push({ id, set });
				if (cur) item.changes.push(id ? `story ${id}` : 'new story');
			}
		});

		// Valuations
		const vals = (obj.valuations as Json[] | undefined) ?? [];
		const curVals = cur ? (ctx.valuations.get(cur.id) ?? []) : [];
		vals.forEach((v, n) => {
			const field = `valuations.${n}`;
			const id = typeof v.id === 'number' ? v.id : null;
			const existing = id ? curVals.find((x) => x.id === id) : undefined;
			if (id && !existing) return problem(`${field}.id`, `Valuation ${id} is not a valuation of this object. Leave the id out to add a new valuation.`);
			const set: Record<string, unknown> = {};
			if (!existing && (v.amount === undefined || !v.valuedOn)) return problem(field, 'A new valuation needs an amount and valuedOn.');
			if ('amount' in v && (!existing || existing.amount !== v.amount)) set.amount = v.amount;
			if ('valuedOn' in v) {
				if (!validDate(String(v.valuedOn))) return problem(`${field}.valuedOn`, `${String(v.valuedOn)} is not a date. Use YYYY-MM-DD.`);
				if (!existing || String(existing.valuedOn).slice(0, 10) !== v.valuedOn) set.valuedOn = v.valuedOn;
			}
			if ('currency' in v) {
				const c = String(v.currency).trim().toUpperCase();
				if (!/^[A-Z]{3}$/.test(c)) return problem(`${field}.currency`, `${String(v.currency)} is not a three letter currency code, for example AUD.`);
				if (!existing || existing.currency !== c) set.currency = c;
			} else if (!existing) set.currency = ctx.currency;
			if ('type' in v && (!existing || existing.type !== v.type)) set.type = v.type;
			for (const k of ['valuer', 'notes'] as const)
				if (k in v) {
					const t = typeof v[k] === 'string' && (v[k] as string).trim() ? (v[k] as string).trim() : null;
					if (!existing || (existing[k] ?? null) !== t) set[k] = t;
				}
			if (Object.keys(set).length) {
				item.valuations.push({ id, set });
				if (cur) item.changes.push(id ? `valuation ${id}` : 'new valuation');
			}
		});

		if (cur && item.changes.length) {
			if (cur.status === 'deleted' || cur.status === 'exited') {
				problem('number', `${cur.objectNumber} is ${cur.status === 'deleted' ? 'Deleted' : 'Exited'}, so its record is read only.`);
				return;
			}
			item.action = 'update';
		}
		if (!cur) {
			if (accession) {
				const key = accession.toLowerCase();
				if (newAccessions.has(key)) problem('accessionNumber', `Accession number ${accession} is also used by object ${newAccessions.get(key)} in the file.`);
				newAccessions.set(key, row);
			}
			const party = (path: string) => {
				const v = get(obj, path).value;
				return typeof v === 'string' && v.trim() ? v.trim() : null;
			};
			const entryDate = get(obj, 'entry.date').value;
			item.add = { accessionNumber: accession, entryDate: typeof entryDate === 'string' && entryDate ? entryDate : ctx.today, entrySource: party('entry.source'), acquisitionSource: party('acquisition.source') };
			if (!('visibility' in item.set)) item.set.visibility = vis;
		}
		items.push(item);
		if (cur && item.action === 'update' && (item.moveTo || 'collectionGroupId' in item.set))
			followParents.push({ item, from: cur.currentLocationId, moveTo: item.moveTo, group: item.set.collectionGroupId, groupChanged: 'collectionGroupId' in item.set });
	});

	// Parts go with their whole, unless the file changes the part's own location or collection.
	const follows: PartFollow[] = [];
	const ownMove = new Set(items.filter((i) => i.id && i.moveTo).map((i) => i.id!));
	const ownGroup = new Set(items.filter((i) => i.id && 'collectionGroupId' in i.set).map((i) => i.id!));
	const handled = new Set<number>();
	for (const p of followParents) {
		const stack = [p.item.id!];
		while (stack.length) {
			const parent = stack.pop()!;
			for (const part of ctx.parts.get(parent) ?? []) {
				stack.push(part.id);
				if (handled.has(part.id) || part.status === 'exited') continue;
				handled.add(part.id);
				const move = p.moveTo && !ownMove.has(part.id) && part.currentLocationId !== p.moveTo && part.currentLocationId !== ctx.onLoanLocationId ? p.moveTo : null;
				const follow: PartFollow = { id: part.id, number: part.objectNumber, from: part.currentLocationId, moveTo: move };
				if (p.groupChanged && !ownGroup.has(part.id) && part.collectionGroupId !== p.group) follow.group = p.group as Ref | null;
				if (follow.moveTo || 'group' in follow) follows.push(follow);
			}
		}
	}

	const counts = { add: 0, update: 0, unchanged: 0 };
	for (const it of items) counts[it.action]++;
	problems.sort((a, b) => a.row - b.row);
	return { items, follows, problems, warnings, unknownLocations, newValues: [...newValues].sort(), counts };
}

// ---------------------------------------------------------------------------
// Reading what the plan needs
// ---------------------------------------------------------------------------

/** Everything planImport needs from the database for these objects, read in a few queries. */
export async function loadPlanContext(objects: Json[], role: string | null | undefined): Promise<PlanContext> {
	const { regional, records, loans } = await getSettings('regional', 'records', 'loans');
	const numbers = [...new Set(objects.map((x) => (typeof x.number === 'string' ? x.number.trim() : '')).filter(Boolean))];
	const accessions = [...new Set(objects.map((x) => (typeof x.accessionNumber === 'string' ? x.accessionNumber.trim().toLowerCase() : '')).filter(Boolean))];
	const [L, locs, lists] = await Promise.all([
		loadLookups(role),
		db().select({ id: schema.location.id, code: schema.location.code, active: schema.location.active }).from(schema.location),
		db().select({ id: schema.lookup.id, list: schema.lookup.list }).from(schema.lookup)
	]);
	L.labelList = new Map(lists.map((l) => [l.id, l.list]));
	const matched: ObjectRow[] = [];
	for (let i = 0; i < Math.max(numbers.length, accessions.length); i += 1000) {
		const n = numbers.slice(i, i + 1000);
		const a = accessions.slice(i, i + 1000);
		const conds = [n.length ? inArray(o.objectNumber, n) : null, a.length ? inArray(sql`lower(${o.accessionNumber})`, a) : null].filter((c) => c !== null);
		if (conds.length) matched.push(...(await db().select().from(o).where(or(...conds))));
	}
	const ids = matched.map((m) => m.id);
	const stories = new Map<number, StoryRow[]>();
	const valuations = new Map<number, ValuationRow[]>();
	const parts: PlanContext['parts'] = new Map();
	for (let i = 0; i < ids.length; i += 1000) {
		const slice = ids.slice(i, i + 1000);
		const [s, v] = await Promise.all([
			db()
				.select()
				.from(schema.story)
				.where(and(inArray(schema.story.objectId, slice), eq(schema.story.active, true))),
			db()
				.select()
				.from(schema.valuation)
				.where(and(inArray(schema.valuation.objectId, slice), eq(schema.valuation.active, true)))
		]);
		for (const x of s) stories.set(x.objectId, [...(stories.get(x.objectId) ?? []), x]);
		for (const x of v) valuations.set(x.objectId, [...(valuations.get(x.objectId) ?? []), x]);
	}
	// Parts of matched objects, and their parts in turn.
	let frontier = ids;
	const done = new Set(ids);
	while (frontier.length) {
		const kids = await db()
			.select({ id: o.id, parentId: o.parentId, objectNumber: o.objectNumber, status: o.status, currentLocationId: o.currentLocationId, collectionGroupId: o.collectionGroupId })
			.from(o)
			.where(and(inArray(o.parentId, frontier.slice(0, 5000)), sql`${o.status} <> 'deleted'`));
		frontier = frontier.slice(5000);
		for (const k of kids) {
			parts.set(k.parentId!, [...(parts.get(k.parentId!) ?? []), k]);
			if (!done.has(k.id)) {
				done.add(k.id);
				frontier.push(k.id);
			}
		}
	}
	return {
		today: todayIn(regional.timeZone),
		currency: regional.currency,
		defaultVisibility: records.defaultVisibility,
		onLoanLocationId: loans.onLoanLocationId ?? null,
		locations: new Map(locs.map((l) => [l.code.toUpperCase(), { id: l.id, active: l.active }])),
		byNumber: new Map(matched.map((m) => [m.objectNumber, m])),
		byAccession: new Map(matched.filter((m) => m.accessionNumber).map((m) => [m.accessionNumber!.toLowerCase(), m])),
		L,
		stories,
		valuations,
		parts
	};
}

/**
 * Plan a JSON import (the dry run): what would be created, changed or refused. `role` is the role of
 * the person who uploaded the file: restricted user fields are only changed for an Admin.
 */
export async function planFile(objects: Json[], role: string | null | undefined) {
	return planImport(objects, await loadPlanContext(objects, role));
}

// ---------------------------------------------------------------------------
// Running the import
// ---------------------------------------------------------------------------

export interface UndoRecord {
	created: number[];
	updated: { id: number; before: Record<string, unknown> }[];
	moves: { id: number; from: number; to: number }[];
	stories: { created: number[]; updated: { id: number; before: Record<string, unknown> }[] };
	valuations: { created: number[]; updated: { id: number; before: Record<string, unknown> }[] };
}

/** Save a plan in one transaction. Returns the undo record. */
export async function applyPlan(plan: Plan, batch: { id: number; filename: string }, userId: string, kind = 'JSON import'): Promise<UndoRecord> {
	const { numbering } = await getSettings('numbering');
	const undo: UndoRecord = { created: [], updated: [], moves: [], stories: { created: [], updated: [] }, valuations: { created: [], updated: [] } };
	const note = `${kind} ${batch.id}`;
	await db().transaction(async (tx: Tx) => {
		const cache = new Map<string, number>();
		const log = (table: string, id: number, action: string, changes?: Record<string, { before: unknown; after: unknown }>) =>
			tx.insert(schema.auditLog).values({ userId, tableName: table, recordId: String(id), action, changes: changes && Object.keys(changes).length ? changes : null, note });
		const lookup = async (list: LookupList, label: string) => {
			const key = `${list}:${label.toLowerCase()}`;
			if (cache.has(key)) return cache.get(key)!;
			let [row] = await tx
				.select({ id: schema.lookup.id })
				.from(schema.lookup)
				.where(and(eq(schema.lookup.list, list), sql`lower(${schema.lookup.label}) = ${label.toLowerCase()}`));
			if (!row) {
				[row] = await tx.insert(schema.lookup).values({ list, label, sortOrder: 500 }).returning({ id: schema.lookup.id });
				await log('lookup', row.id, 'create');
			}
			cache.set(key, row.id);
			return row.id;
		};
		const named = async (kind: 'group' | 'party', name: string) => {
			const key = `${kind}:${name.toLowerCase()}`;
			if (cache.has(key)) return cache.get(key)!;
			const t = kind === 'group' ? schema.collectionGroup : schema.party;
			let [row] = await tx
				.select({ id: t.id })
				.from(t)
				.where(and(sql`lower(${t.name}) = ${name.toLowerCase()}`, eq(t.active, true)));
			if (!row) {
				[row] =
					kind === 'group'
						? await tx.insert(schema.collectionGroup).values({ name, createdBy: userId, updatedBy: userId }).returning({ id: schema.collectionGroup.id })
						: await tx.insert(schema.party).values({ name, kind: 'unknown', createdBy: userId, updatedBy: userId }).returning({ id: schema.party.id });
				await log(kind === 'group' ? 'collection_group' : 'party', row.id, 'create');
			}
			cache.set(key, row.id);
			return row.id;
		};
		const resolve = async (v: unknown): Promise<unknown> => {
			if (!isRef(v)) return v;
			if (v.ref === 'lookup') return lookup(v.list, v.label);
			if (v.ref === 'lookups') {
				const ids: number[] = [];
				for (const l of v.labels) ids.push(await lookup(v.list, l));
				return ids;
			}
			return named(v.ref, v.name);
		};
		const resolveAll = async (set: Record<string, unknown>) => {
			const out: Record<string, unknown> = {};
			for (const [k, v] of Object.entries(set)) {
				const r = Array.isArray(v) && v.some(isRef) ? await Promise.all(v.map(resolve)) : await resolve(v);
				out[k] = r;
			}
			return out;
		};
		const move = async (id: number, from: number, to: number, reason: string) => {
			await tx.update(o).set({ currentLocationId: to, updatedBy: userId }).where(eq(o.id, id));
			await tx.insert(schema.movement).values({ objectId: id, fromLocationId: from, toLocationId: to, movedBy: userId, reason });
			await log('object', id, 'move', { currentLocationId: { before: from, after: to } });
			undo.moves.push({ id, from, to });
		};

		let receipt: string | null = null;
		const nextNumber = async () => {
			for (;;) {
				const [{ n }] = (await tx.execute(sql`SELECT nextval('object_number_seq')::int AS n`)) as unknown as { n: number }[];
				const num = formatSequenceNumber(numbering.objectPrefix, numbering.objectDigits, n);
				const taken = await tx.select({ id: o.id }).from(o).where(eq(o.objectNumber, num));
				if (!taken.length) return num;
			}
		};
		const storiesAndValuations = async (objectId: number, item: PlanItem) => {
			for (const s of item.stories) {
				const set = await resolveAll(s.set);
				if (s.id) {
					const [cur] = await tx.select().from(schema.story).where(eq(schema.story.id, s.id));
					const before = Object.fromEntries(Object.keys(set).map((k) => [k, (cur as Json)[k]]));
					await tx
						.update(schema.story)
						.set({ ...set, updatedBy: userId })
						.where(eq(schema.story.id, s.id));
					const changes = diff(before, set);
					if ('userFields' in changes) {
						delete changes.userFields;
						Object.assign(changes, userFieldChanges(cur.userFields, set.userFields as UserFieldValues));
					}
					await log('story', s.id, 'update', changes);
					undo.stories.updated.push({ id: s.id, before });
				} else {
					const [row] = await tx
						.insert(schema.story)
						.values({ title: String(set.title), ...set, objectId, createdBy: userId, updatedBy: userId })
						.returning({ id: schema.story.id });
					await log('story', row.id, 'create');
					undo.stories.created.push(row.id);
				}
			}
			for (const v of item.valuations) {
				const set = v.set;
				if (v.id) {
					const [cur] = await tx.select().from(schema.valuation).where(eq(schema.valuation.id, v.id));
					const before = Object.fromEntries(Object.keys(set).map((k) => [k, (cur as Json)[k]]));
					await tx
						.update(schema.valuation)
						.set({ ...set, updatedBy: userId })
						.where(eq(schema.valuation.id, v.id));
					await log('valuation', v.id, 'update', diff(before, set));
					undo.valuations.updated.push({ id: v.id, before });
				} else {
					const [row] = await tx
						.insert(schema.valuation)
						.values({ amount: Number(set.amount), currency: String(set.currency), valuedOn: String(set.valuedOn), ...set, objectId, createdBy: userId, updatedBy: userId })
						.returning({ id: schema.valuation.id });
					await log('valuation', row.id, 'create');
					undo.valuations.created.push(row.id);
				}
			}
		};

		for (const item of plan.items) {
			if (item.action === 'unchanged') continue;
			const set = await resolveAll(item.set);
			if (item.action === 'update') {
				const id = item.id!;
				const [cur] = await tx.select().from(o).where(eq(o.id, id));
				if (Object.keys(set).length) {
					const before = Object.fromEntries(Object.keys(set).map((k) => [k, (cur as Json)[k]]));
					await tx
						.update(o)
						.set({ ...set, updatedBy: userId })
						.where(eq(o.id, id));
					const changes = diff(before, set);
					if ('userFields' in changes) {
						delete changes.userFields;
						Object.assign(changes, userFieldChanges(cur.userFields, set.userFields as UserFieldValues));
					}
					await log('object', id, 'update', changes);
					undo.updated.push({ id, before });
				}
				if (item.moveTo) await move(id, cur.currentLocationId, item.moveTo, `JSON import`);
				await storiesAndValuations(id, item);
				continue;
			}
			// A new object
			const add = item.add!;
			const accessioned = !!add.accessionNumber;
			if (!accessioned && !receipt) {
				const [{ n }] = (await tx.execute(sql`SELECT nextval('receipt_number_seq')::int AS n`)) as unknown as { n: number }[];
				receipt = formatSequenceNumber(numbering.receiptPrefix, numbering.receiptDigits, n);
			}
			const entryPartyId = add.entrySource ? await named('party', add.entrySource) : add.acquisitionSource ? await named('party', add.acquisitionSource) : null;
			const acquisitionPartyId = accessioned ? (add.acquisitionSource ? await named('party', add.acquisitionSource) : entryPartyId) : null;
			const objectNumber = await nextNumber();
			const [created] = await tx
				.insert(o)
				.values({
					...(set as Partial<ObjectRow>),
					title: item.title,
					objectNumber,
					accessionNumber: add.accessionNumber,
					accessionSortKey: add.accessionNumber ? accessionSortKey(add.accessionNumber) : null,
					status: accessioned ? 'accessioned' : 'received',
					currentLocationId: item.moveTo!,
					receiptNumber: accessioned ? null : receipt,
					entryDate: add.entryDate,
					entryPartyId,
					entryNote: (set.entryNote as string | null) ?? `Imported from ${batch.filename} (import ${batch.id})`,
					acquisitionPartyId,
					accessionedAt: accessioned ? new Date() : null,
					accessionedBy: accessioned ? userId : null,
					importBatchId: batch.id,
					createdBy: userId,
					updatedBy: userId
				})
				.returning({ id: o.id });
			await tx.insert(schema.movement).values({ objectId: created.id, toLocationId: item.moveTo!, movedBy: userId, reason: 'JSON import' });
			await tx.insert(schema.procedureEvent).values({ objectId: created.id, type: 'import', userId, details: { batchId: batch.id, mode: 'json' } });
			await log('object', created.id, 'import');
			undo.created.push(created.id);
			await storiesAndValuations(created.id, item);
		}

		for (const f of plan.follows) {
			const [cur] = await tx.select({ status: o.status, loc: o.currentLocationId, group: o.collectionGroupId }).from(o).where(eq(o.id, f.id));
			if (!cur || cur.status === 'deleted' || cur.status === 'exited') continue;
			if ('group' in f) {
				const group = f.group ? await resolve(f.group) : null;
				if (group !== cur.group) {
					await tx.update(o).set({ collectionGroupId: group as number | null, updatedBy: userId }).where(eq(o.id, f.id));
					await log('object', f.id, 'update', { collectionGroupId: { before: cur.group, after: group } });
					undo.updated.push({ id: f.id, before: { collectionGroupId: cur.group } });
				}
			}
			if (f.moveTo && cur.loc !== f.moveTo) await move(f.id, cur.loc, f.moveTo, 'JSON import (moved with its whole)');
		}
	});
	return undo;
}

/** Put back everything a JSON import changed. */
export async function undoJsonImport(batchId: number, undo: UndoRecord, userId: string, kind = 'JSON import') {
	const note = `${kind} ${batchId} undone`;
	await db().transaction(async (tx: Tx) => {
		const log = (table: string, id: number, action: string, changes?: Record<string, { before: unknown; after: unknown }>) =>
			tx.insert(schema.auditLog).values({ userId, tableName: table, recordId: String(id), action, changes: changes && Object.keys(changes).length ? changes : null, note });
		// Newest change first, so a field changed twice ends at its first value.
		for (const m of [...undo.moves].reverse()) {
			const [cur] = await tx.select({ loc: o.currentLocationId, status: o.status }).from(o).where(eq(o.id, m.id));
			// Only when it has not been moved again since.
			if (!cur || cur.loc !== m.to || cur.status === 'deleted') continue;
			await tx.update(o).set({ currentLocationId: m.from, updatedBy: userId }).where(eq(o.id, m.id));
			await tx.insert(schema.movement).values({ objectId: m.id, fromLocationId: m.to, toLocationId: m.from, movedBy: userId, reason: 'JSON import undone' });
			await log('object', m.id, 'move', { currentLocationId: { before: m.to, after: m.from } });
		}
		for (const u of [...undo.updated].reverse()) {
			const [cur] = await tx.select().from(o).where(eq(o.id, u.id));
			if (!cur) continue;
			const now = Object.fromEntries(Object.keys(u.before).map((k) => [k, (cur as Json)[k]]));
			await tx
				.update(o)
				.set({ ...u.before, updatedBy: userId })
				.where(eq(o.id, u.id));
			await log('object', u.id, 'import-undo', diff(now, u.before));
		}
		for (const [table, rec] of [
			[schema.story, undo.stories],
			[schema.valuation, undo.valuations]
		] as const) {
			const name = table === schema.story ? 'story' : 'valuation';
			for (const u of [...rec.updated].reverse()) {
				await tx
					.update(table)
					.set({ ...u.before, updatedBy: userId })
					.where(eq(table.id, u.id));
				await log(name, u.id, 'import-undo');
			}
			for (const id of rec.created) {
				await tx.update(table).set({ active: false, updatedBy: userId }).where(eq(table.id, id));
				await log(name, id, 'retire');
			}
		}
		for (const id of undo.created) {
			const [r] = await tx.select({ status: o.status, accessionNumber: o.accessionNumber }).from(o).where(eq(o.id, id));
			if (!r || r.status === 'deleted') continue;
			await tx.update(o).set({ status: 'deleted', statusBeforeDelete: r.status, accessionNumber: null, accessionSortKey: null, updatedBy: userId }).where(eq(o.id, id));
			await tx.insert(schema.procedureEvent).values({ objectId: id, type: 'import_undo', userId, details: { batchId, accessionNumber: r.accessionNumber } });
			await log('object', id, 'import-undo', { status: { before: r.status, after: 'deleted' }, accessionNumber: { before: r.accessionNumber, after: null } });
		}
	});
	await audit({ userId, table: 'import_batch', recordId: batchId, action: 'import-undo', note: `${undo.created.length} added objects marked Deleted, ${new Set(undo.updated.map((u) => u.id)).size} objects put back, ${undo.stories.created.length} added stories retired, ${undo.stories.updated.length} stories put back` });
}

/** Objects a JSON import added or changed (for the result page). */
export async function jsonBatchObjects(undo: UndoRecord | null, limit = 50) {
	if (!undo) return [];
	const ids = [...new Set([...undo.created, ...undo.updated.map((u) => u.id), ...undo.moves.map((m) => m.id)])];
	if (!ids.length) return [];
	return db()
		.select({ objectNumber: o.objectNumber, accessionNumber: o.accessionNumber, title: o.title, status: o.status })
		.from(o)
		.where(inArray(o.id, ids.slice(0, limit)))
		.orderBy(o.id);
}

/** How many objects an import changed, from its undo record. */
export function changedCount(undo: UndoRecord | null) {
	if (!undo) return 0;
	return new Set([...undo.created, ...undo.updated.map((u) => u.id), ...undo.moves.map((m) => m.id)]).size;
}
