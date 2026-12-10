import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PlanContext } from '../src/lib/server/import-json.ts';
import { planStories, readStoriesFile } from '../src/lib/server/import-stories.ts';

const obj = (id: number, objectNumber: string, accessionNumber: string | null, title: string, status = 'accessioned') => ({ id, objectNumber, accessionNumber, title, status }) as never;
const story = (id: number, objectId: number, title: string, sortOrder = 1) =>
	({ id, objectId, title, body: 'Text', storyteller: null, sourceNote: null, featuredMediaId: null, sortOrder, visibility: 'private', restrictedReasonId: null, userFields: { 'UF-0009': 'Old' }, active: true }) as never;

const storyField = (code: string, name: string, active = true) =>
	({ id: Number(code.slice(3)), code, recordType: 'story', section: 'details', name, description: null, dataType: 'text', choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false, sortOrder: 10, active, legacyKey: null }) as never;

function ctx(objects: { id: number; objectNumber: string; accessionNumber: string | null }[] = [], stories: [number, never[]][] = []): PlanContext {
	const list = objects.length
		? objects
		: [obj(1, 'OBJ-000001', '2020.1.1', 'Tea cup'), obj(2, 'OBJ-000002', null, 'Saucer'), obj(3, 'OBJ-000003', '2020.1.3', 'Old jug', 'deleted')];
	const typed = list as unknown as { id: number; objectNumber: string; accessionNumber: string | null }[];
	return {
		today: '2026-12-05',
		currency: 'AUD',
		defaultVisibility: 'private',
		onLoanLocationId: null,
		locations: new Map(),
		byNumber: new Map(typed.map((o) => [o.objectNumber, o as never])),
		byAccession: new Map(typed.filter((o) => o.accessionNumber).map((o) => [o.accessionNumber!.toLowerCase(), o as never])),
		L: { label: new Map([[30, 'Privacy']]), labelList: new Map([[30, 'restricted_reason']]), location: new Map(), group: new Map(), party: new Map(), user: new Map(), rights: new Map(), userFields: [], storyFields: [storyField('UF-0009', 'Recorded by'), storyField('UF-0010', 'Old field', false)] },
		stories: new Map(stories.length ? stories : [[1, [story(7, 1, 'Grandma', 2)]]]),
		valuations: new Map(),
		parts: new Map()
	};
}

const file = (stories: unknown[]) => JSON.stringify({ format: 'collection-mgr-lite.stories', version: 1, stories });

describe('Stories file', () => {
	it('reads a valid file and rejects files that do not match the format', () => {
		expect(readStoriesFile(file([{ objectNumber: 'OBJ-000001', title: 'A story' }]))).toHaveLength(1);
		expect(() => readStoriesFile('{')).toThrow(/not valid JSON/);
		expect(() => readStoriesFile(JSON.stringify({ format: 'collection-mgr-lite.objects', version: 1, objects: [] }))).toThrow(/objects file/);
		expect(() => readStoriesFile(JSON.stringify({ format: 'x' }))).toThrow(/not a Collection Manager Lite stories file/);
		expect(() => readStoriesFile(file([{ title: 'No object' }]))).toThrow(/Story 1 needs an objectNumber or an accessionNumber/);
		expect(() => readStoriesFile(file([{ objectNumber: 'OBJ-000001', titel: 'Typo' }]))).toThrow(/additional properties \(titel\)/);
		expect(() => readStoriesFile(file([]))).toThrow(/no stories/);
	});
});

describe('Stories import plan', () => {
	it('adds stories by object number or accession number, after the object’s other stories', () => {
		const p = planStories(
			[
				{ objectNumber: 'OBJ-000001', title: 'Sunday tea', markdown: '## Sunday tea\n\nText', visibility: 'public' },
				{ accessionNumber: '2020.1.1', title: 'Another', storyteller: 'Donor' },
				{ objectNumber: 'OBJ-000002', title: 'Saucer story' }
			],
			ctx()
		);
		expect(p.plan.problems).toEqual([]);
		expect(p.counts).toEqual({ add: 3, update: 0, unchanged: 0, objects: 2 });
		const cup = p.plan.items.find((i) => i.id === 1)!;
		expect(cup.stories.map((s) => [s.id, s.set.title, s.set.sortOrder])).toEqual([
			[null, 'Sunday tea', 12],
			[null, 'Another', 22]
		]);
		expect(cup.stories[0].set.visibility).toBe('public');
		expect(cup.stories[0].set.body).toBe('## Sunday tea\n\nText');
	});

	it('updates a story with the same title, and leaves an identical one alone', () => {
		const changed = planStories([{ objectNumber: 'OBJ-000001', title: 'grandma', markdown: 'New text' }], ctx());
		expect(changed.counts).toMatchObject({ add: 0, update: 1 });
		expect(changed.plan.items[0].stories[0]).toEqual({ id: 7, set: { title: 'grandma', body: 'New text' } });
		const same = planStories([{ objectNumber: 'OBJ-000001', title: 'Grandma', markdown: 'Text' }], ctx());
		expect(same.counts).toMatchObject({ add: 0, update: 0, unchanged: 1 });
		expect(same.plan.items).toEqual([]);
	});

	it('sets story user fields by code, skipping unknown and retired ones with a warning', () => {
		readStoriesFile(file([{ objectNumber: 'OBJ-000001', title: 'Grandma', userFields: { 'UF-0009': 'New' } }]));
		expect(() => readStoriesFile(file([{ objectNumber: 'OBJ-000001', title: 'Grandma', userFields: { Recorded: 'x' } }]))).toThrow(/property name/);
		const p = planStories([{ objectNumber: 'OBJ-000001', title: 'Grandma', userFields: { 'UF-0009': 'New', 'UF-0010': 'x', 'UF-0099': 'y' } }], ctx());
		expect(p.plan.problems).toEqual([]);
		expect(p.plan.items[0].stories[0]).toEqual({ id: 7, set: { userFields: { 'UF-0009': 'New' } } });
		expect(p.plan.warnings.map((w) => w.field)).toEqual(['userFields.UF-0010', 'userFields.UF-0099']);
		const cleared = planStories([{ objectNumber: 'OBJ-000001', title: 'Grandma', userFields: { 'UF-0009': null } }], ctx());
		expect(cleared.plan.items[0].stories[0].set).toEqual({ userFields: {} });
	});

	it('lists unknown, deleted and repeated objects and stories as problems', () => {
		const p = planStories(
			[
				{ objectNumber: 'OBJ-999999', title: 'Nope' },
				{ accessionNumber: '1999.9.9', title: 'Nope' },
				{ objectNumber: 'OBJ-000003', title: 'Jug' },
				{ objectNumber: 'OBJ-000002', title: 'Twice' },
				{ objectNumber: 'OBJ-000002', title: 'twice' },
				{ objectNumber: 'OBJ-000001', id: 99, title: 'Wrong id' },
				{ objectNumber: 'OBJ-000002', title: 'Secret', visibility: 'restricted' }
			],
			ctx()
		);
		expect(p.plan.problems.map((x) => [x.row, x.field])).toEqual([
			[1, 'objectNumber'],
			[2, 'accessionNumber'],
			[3, 'objectNumber'],
			[5, 'title'],
			[6, 'id'],
			[7, 'restrictedReason']
		]);
	});

	it('warns when objectTitle does not match, and adds a new restricted reason', () => {
		const p = planStories([{ objectNumber: 'OBJ-000001', objectTitle: 'Teapot', title: 'Kept', visibility: 'restricted', restrictedReason: 'Donor condition' }], ctx());
		expect(p.plan.problems).toEqual([]);
		expect(p.plan.warnings[0].message).toMatch(/Teapot/);
		expect(p.plan.newValues).toEqual(['Restricted reason: Donor condition']);
	});
});

describe('Sci-Fi sample stories', () => {
	const objects = JSON.parse(readFileSync(new URL('../seed/sci-fi/sci-fi-objects.json', import.meta.url), 'utf8')).objects as { accessionNumber?: string; title: string; stories?: { title: string }[] }[];
	const text = readFileSync(new URL('../seed/sci-fi/sci-fi-stories.json', import.meta.url), 'utf8');

	it('matches the stories schema and passes the dry run once the objects are imported', () => {
		const stories = readStoriesFile(text);
		expect(stories.length).toBeGreaterThanOrEqual(240);
		// As if sci-fi-objects.json had been imported: accessioned objects with their stories.
		const accessioned = objects.filter((o) => o.accessionNumber);
		const rows = accessioned.map((o, i) => obj(i + 1, `OBJ-${String(i + 1).padStart(6, '0')}`, o.accessionNumber!, o.title));
		const existing = accessioned.map((o, i) => [i + 1, (o.stories ?? []).map((s, n) => story(10000 + i * 10 + n, i + 1, s.title))] as [number, never[]]);
		const p = planStories(stories, ctx(rows, existing));
		expect(p.plan.problems).toEqual([]);
		expect(p.plan.warnings).toEqual([]);
		expect(p.counts.add).toBe(stories.length);
	});
});
