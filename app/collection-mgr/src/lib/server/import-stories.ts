/**
 * Stories file import: a JSON file of stories (src/lib/stories-json.schema.json)
 * adds stories to objects already in the collection, or updates their stories.
 *
 *   - Each story names its object by object number, or by accession number
 *     when there is no object number (the same order as Import JSON). The
 *     file never creates objects: one story whose object cannot be found is a
 *     problem, and any problem holds back the whole file.
 *   - A story with an id updates that story. Without an id, a story with the
 *     same title (ignoring case) as one the object already has updates that
 *     story, so loading the same file twice changes nothing. Any other story
 *     is added, after the object's other stories unless it gives a sortOrder.
 *   - Deleted and Exited objects are read only.
 *   - The plan is turned into the same shape as an Import JSON plan, so it is
 *     saved, recorded in the audit log and undone by the same code.
 */
import Ajv2020 from 'ajv/dist/2020.js';
import { eq, inArray } from 'drizzle-orm';
import jsonSchema from '#lib/stories-json.schema.json';
import { db, schema } from './db';
import { JsonImportError, loadPlanContext, storyChanges, type Json, type LookupList, type Plan, type PlanContext, type PlanItem, type Problem, type Ref, type UndoRecord } from './import-json';

export const STORIES_FORMAT = 'collection-mgr-lite.stories';
export const STORIES_VERSION = 1;
export const MAX_STORIES = 5000;
export const MAX_STORIES_MB = 20;

let validator: ReturnType<Ajv2020['compile']> | null = null;
function validate(doc: unknown) {
	if (!validator) validator = new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(jsonSchema);
	return validator(doc) ? [] : (validator.errors ?? []);
}

/** "/stories/3/title" > "Story 4, title". */
function wherePath(path: string) {
	const m = /^\/stories\/(\d+)(?:\/(.*))?$/.exec(path);
	if (!m) return path ? path.slice(1).replaceAll('/', '.') : 'the file';
	return `Story ${Number(m[1]) + 1}${m[2] ? `, ${m[2].replaceAll('/', '.')}` : ''}`;
}

/** Parse and check a stories file. Throws with readable messages when it does not match the format. */
export function readStoriesFile(text: string): Json[] {
	let doc: unknown;
	try {
		doc = JSON.parse(text.replace(/^﻿/, ''));
	} catch (e) {
		throw new JsonImportError(`The file is not valid JSON (${(e as Error).message}).`);
	}
	const d = doc as Json | null;
	if (d && typeof d === 'object' && d.format === 'collection-mgr-lite.objects')
		throw new JsonImportError('This is an objects file (made by Export JSON). Upload it on Objects, Import, Import JSON instead.');
	if (!d || typeof d !== 'object' || d.format !== STORIES_FORMAT) throw new JsonImportError(`This is not a Collection Manager Lite stories file. It needs "format": "${STORIES_FORMAT}".`);
	if (d.version !== STORIES_VERSION) throw new JsonImportError(`This file is version ${String(d.version)} of the stories format; this app reads version ${STORIES_VERSION}.`);
	const errors = validate(doc);
	if (errors.length) {
		// anyOf failures repeat for every branch; keep one plain message per story.
		const seen = new Set<string>();
		const lines: string[] = [];
		for (const e of errors) {
			let line: string;
			if (e.keyword === 'anyOf' || (e.keyword === 'required' && /objectNumber|accessionNumber/.test(String((e.params as { missingProperty?: string }).missingProperty))))
				line = `${wherePath(e.instancePath)} needs an objectNumber or an accessionNumber`;
			else if (/\/(objectNumber|accessionNumber)$/.test(e.instancePath) && e.keyword === 'minLength') line = `${wherePath(e.instancePath)} is empty`;
			else {
				const extra = e.keyword === 'additionalProperties' ? ` (${String((e.params as { additionalProperty: string }).additionalProperty)})` : e.keyword === 'enum' ? `: ${(e.params as { allowedValues: unknown[] }).allowedValues.map(String).join(', ')}` : '';
				line = `${wherePath(e.instancePath)} ${e.message}${extra}`;
			}
			if (!seen.has(line)) (seen.add(line), lines.push(line));
		}
		throw new JsonImportError(`The file does not match the format: ${lines.slice(0, 10).join('; ')}${lines.length > 10 ? `; and ${lines.length - 10} more` : ''}.`);
	}
	const stories = d.stories as Json[];
	if (!stories.length) throw new JsonImportError('The file has no stories.');
	if (stories.length > MAX_STORIES) throw new JsonImportError(`The file has ${stories.length} stories. Import at most ${MAX_STORIES} at a time: split the file.`);
	return stories;
}

export interface StoryPreview {
	row: number;
	action: 'add' | 'update';
	number: string;
	accessionNumber: string | null;
	objectTitle: string;
	title: string;
	changes: string[];
}

export interface StoriesPlan {
	/** In the Import JSON shape, so applyPlan can save it. */
	plan: Plan;
	preview: StoryPreview[];
	counts: { add: number; update: number; unchanged: number; objects: number };
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const CHANGE_NAMES: Record<string, string> = { title: 'title', body: 'text', storyteller: 'storyteller', sourceNote: 'source', sortOrder: 'order', visibility: 'visibility', restrictedReasonId: 'restricted reason' };

/** Work out what a stories file would do. Nothing is saved. */
export function planStories(stories: Json[], ctx: PlanContext): StoriesPlan {
	const problems: Problem[] = [];
	const warnings: Problem[] = [];
	const newValues = new Set<string>();
	const preview: StoryPreview[] = [];
	const counts = { add: 0, update: 0, unchanged: 0, objects: 0 };
	const listOf = ctx.L.labelList ?? new Map<number, string>();
	const lookupRef = (list: LookupList, label: string): number | Ref => {
		for (const [id, l] of ctx.L.label) if (listOf.get(id) === list && l.toLowerCase() === label.toLowerCase()) return id;
		newValues.add(`Restricted reason: ${label}`);
		return { ref: 'lookup', list, label };
	};
	const items = new Map<number, PlanItem>();
	/** Object id > lower case titles in the file, with the story they came from. */
	const titlesInFile = new Map<number, Map<string, number>>();
	const idsInFile = new Map<number, number>();
	/** Object id > next sort order for added stories. */
	const nextOrder = new Map<number, number>();

	stories.forEach((st, i) => {
		const row = i + 1;
		const problem = (field: string, message: string) => problems.push({ row, field, message });
		const number = str(st.objectNumber);
		const accession = str(st.accessionNumber);
		const obj = number ? ctx.byNumber.get(number) : accession ? ctx.byAccession.get(accession.toLowerCase()) : undefined;
		if (!obj) {
			if (number) problem('objectNumber', `${number} is not in this collection. Stories are only added to objects that are already recorded.`);
			else problem('accessionNumber', `No object has accession number ${accession}. Stories are only added to objects that are already recorded.`);
			return;
		}
		if (obj.status === 'deleted' || obj.status === 'exited') {
			problem(number ? 'objectNumber' : 'accessionNumber', `${obj.objectNumber} is ${obj.status === 'deleted' ? 'Deleted' : 'Exited'}, so its record is read only.`);
			return;
		}
		const fileTitle = str(st.objectTitle);
		if (fileTitle && fileTitle.toLowerCase() !== obj.title.trim().toLowerCase())
			warnings.push({ row, field: 'objectTitle', message: `The file says "${fileTitle}", but ${obj.objectNumber} is "${obj.title}". Check the story is for the right object.` });

		const current = ctx.stories.get(obj.id) ?? [];
		const id = typeof st.id === 'number' ? st.id : null;
		const title = str(st.title);
		let existing = id ? current.find((s) => s.id === id) : undefined;
		if (id && !existing) return problem('id', `Story ${id} is not a story of ${obj.objectNumber}. Leave the id out to add a new story.`);
		if (!existing && title) existing = current.find((s) => s.title.trim().toLowerCase() === title.toLowerCase());
		if (existing) {
			if (idsInFile.has(existing.id)) return problem(id ? 'id' : 'title', `Story ${idsInFile.get(existing.id)} in the file already changes this story of ${obj.objectNumber}. List each story once.`);
			idsInFile.set(existing.id, row);
		}
		if (title) {
			const seen = titlesInFile.get(obj.id) ?? new Map<string, number>();
			const key = title.toLowerCase();
			if (seen.has(key)) return problem('title', `Story ${seen.get(key)} in the file gives ${obj.objectNumber} a story with the same title. Give each story of an object its own title.`);
			seen.set(key, row);
			titlesInFile.set(obj.id, seen);
		}

		const set = storyChanges(st, existing, ctx.L, lookupRef, problem, (field, message) => warnings.push({ row, field, message }));
		if (!existing && !('sortOrder' in set)) {
			// Steps of 10, as when a story is added on the record page.
			const next = nextOrder.get(obj.id) ?? Math.max(0, ...current.map((s) => s.sortOrder)) + 10;
			set.sortOrder = next;
			nextOrder.set(obj.id, next + 10);
		}
		if (!Object.keys(set).length) {
			counts.unchanged++;
			return;
		}
		let item = items.get(obj.id);
		if (!item) {
			item = { row, action: 'update', id: obj.id, number: obj.objectNumber, title: obj.title, changes: [], set: {}, moveTo: null, stories: [], valuations: [] };
			items.set(obj.id, item);
		}
		item.stories.push({ id: existing?.id ?? null, set });
		item.changes.push(existing ? `story ${existing.id}` : 'new story');
		counts[existing ? 'update' : 'add']++;
		preview.push({
			row,
			action: existing ? 'update' : 'add',
			number: obj.objectNumber,
			accessionNumber: obj.accessionNumber,
			objectTitle: obj.title,
			title: String(set.title ?? existing?.title ?? ''),
			changes: existing ? Object.keys(set).map((k) => CHANGE_NAMES[k] ?? k) : []
		});
	});

	counts.objects = items.size;
	problems.sort((a, b) => a.row - b.row);
	const planItems = [...items.values()];
	return {
		plan: {
			items: planItems,
			follows: [],
			problems,
			warnings,
			unknownLocations: [],
			newValues: [...newValues].sort(),
			counts: { add: 0, update: planItems.length, unchanged: 0 }
		},
		preview,
		counts
	};
}

/** What the plan needs from the database: the named objects and their stories. */
export async function planStoriesFile(stories: Json[], role: string | null | undefined = null) {
	const refs = stories.map((s) => ({ number: str(s.objectNumber), accessionNumber: str(s.objectNumber) ? null : str(s.accessionNumber) }));
	// The role decides which story user fields the file may set (restricted ones for Admins only).
	return planStories(stories, await loadPlanContext(refs, role));
}

/** Stories an import added or changed, with their objects (for the result page). */
export async function storiesBatchList(undo: UndoRecord | null, limit = 50) {
	if (!undo) return [];
	const ids = [...new Set([...undo.stories.created, ...undo.stories.updated.map((u) => u.id)])];
	if (!ids.length) return [];
	const created = new Set(undo.stories.created);
	const rows = await db()
		.select({ id: schema.story.id, title: schema.story.title, active: schema.story.active, objectNumber: schema.object.objectNumber, accessionNumber: schema.object.accessionNumber, objectTitle: schema.object.title })
		.from(schema.story)
		.innerJoin(schema.object, eq(schema.object.id, schema.story.objectId))
		.where(inArray(schema.story.id, ids.slice(0, limit)))
		.orderBy(schema.story.id);
	return rows.map((r) => ({ ...r, added: created.has(r.id) }));
}

/** How many stories an import created or changed, from its undo record. */
export function storiesChangedCount(undo: UndoRecord | null) {
	if (!undo) return 0;
	return new Set([...undo.stories.created, ...undo.stories.updated.map((u) => u.id)]).size;
}
