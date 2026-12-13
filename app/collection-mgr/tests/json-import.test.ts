import { describe, expect, it } from 'vitest';
import { planImport, readObjectsFile, type PlanContext } from '../src/lib/server/import-json.ts';

const row = (over: Record<string, unknown> = {}) =>
	({
		id: 1,
		objectNumber: 'OBJ-000001',
		accessionNumber: '2020.1.1',
		accessionSortKey: null,
		status: 'accessioned',
		statusBeforeDelete: null,
		title: 'Tea cup',
		description: null,
		objectTypeId: 10,
		materialIds: [20],
		hazardIds: [],
		hazardNote: null,
		subjectTags: ['tea'],
		maker: null,
		dateMade: null,
		dateMadeFrom: null,
		dateMadeTo: null,
		heightMm: 65,
		widthMm: null,
		depthMm: null,
		weightG: null,
		dimensionsNote: null,
		creditLine: null,
		conditionId: null,
		conditionNote: null,
		conditionDate: null,
		inscription: null,
		notes: null,
		parentId: null,
		collectionGroupId: null,
		currentLocationId: 100,
		visibility: 'private',
		restrictedReasonId: null,
		restrictedNote: null,
		userFields: {},
		receiptNumber: null,
		entryDate: null,
		entryReasonId: null,
		entryPartyId: null,
		entryNote: null,
		decision: null,
		decisionAt: null,
		decisionBy: null,
		decisionNote: null,
		acquisitionMethodId: null,
		acquisitionPartyId: null,
		acquisitionDate: null,
		acquisitionNote: null,
		titleTransferred: false,
		accessionedAt: null,
		accessionedBy: null,
		exitStartedAt: null,
		exitStartedBy: null,
		exitReasonId: null,
		exitPartyId: null,
		exitDate: null,
		exitAuthorisedBy: null,
		exitNote: null,
		exitedAt: null,
		exitedBy: null,
		statusBeforeExit: null,
		searchText: null,
		importBatchId: null,
		missingAt: null,
		missingStocktakeId: null,
		createdBy: null,
		updatedBy: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		...over
	}) as never;

function ctx(): PlanContext {
	const cup = row();
	const part = row({ id: 2, objectNumber: 'OBJ-000002', accessionNumber: null, parentId: 1, title: 'Saucer' });
	return {
		today: '2026-12-03',
		currency: 'AUD',
		defaultVisibility: 'private',
		onLoanLocationId: 999,
		locations: new Map([
			['STORE-A', { id: 100, active: true }],
			['HALL', { id: 101, active: true }],
			['OLD', { id: 102, active: false }]
		]),
		byNumber: new Map([
			['OBJ-000001', cup],
			['OBJ-000002', part]
		]),
		byAccession: new Map([['2020.1.1', cup]]),
		L: {
			label: new Map([
				[10, 'Ceramic'],
				[20, 'Porcelain'],
				[30, 'Culturally sensitive'],
				[40, 'Asbestos']
			]),
			labelList: new Map([
				[10, 'object_type'],
				[20, 'material'],
				[30, 'restricted_reason'],
				[40, 'hazard']
			]),
			location: new Map([
				[100, { code: 'STORE-A', name: 'Store A', path: 'Store A' }],
				[101, { code: 'HALL', name: 'Hall', path: 'Hall' }]
			]),
			group: new Map(),
			party: new Map(),
			user: new Map(),
			rights: new Map(),
			userFields: [
				{ id: 1, code: 'UF-0001', recordType: 'object', section: 'more', name: 'Former owner', description: null, dataType: 'text', choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false, sortOrder: 10, active: true, legacyKey: 'text1' },
				{ id: 2, code: 'UF-0002', recordType: 'object', section: 'more', name: 'Weight class', description: null, dataType: 'number', choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false, sortOrder: 20, active: true, legacyKey: null },
				{ id: 3, code: 'UF-0003', recordType: 'object', section: 'more', name: 'Old field', description: null, dataType: 'text', choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false, sortOrder: 30, active: false, legacyKey: null }
			]
		},
		stories: new Map([[1, [{ id: 7, objectId: 1, title: 'Grandma', body: 'Text', storyteller: null, sourceNote: null, featuredMediaId: null, sortOrder: 0, visibility: 'private', restrictedReasonId: null, active: true } as never]]]),
		valuations: new Map(),
		parts: new Map([[1, [{ id: 2, objectNumber: 'OBJ-000002', status: 'accessioned', currentLocationId: 100, collectionGroupId: null }]]])
	};
}

const file = (objects: unknown[]) => JSON.stringify({ format: 'collection-mgr-lite.objects', version: 1, objects });

describe('JSON objects file', () => {
	it('reads a valid file and rejects files that do not match the format', () => {
		expect(readObjectsFile(file([{ number: 'OBJ-000001', title: 'Cup' }]))).toHaveLength(1);
		expect(() => readObjectsFile('{')).toThrow(/not valid JSON/);
		expect(() => readObjectsFile(JSON.stringify({ objects: [] }))).toThrow(/not a Collection Manager Lite objects file/);
		expect(() => readObjectsFile(file([{ titel: 'Cup' }]))).toThrow(/Object 1 must NOT have additional properties \(titel\)/);
		expect(() => readObjectsFile(file([{ visibility: 'secret' }]))).toThrow(/Object 1, visibility must be equal to one of the allowed values/);
	});
});

describe('JSON import plan', () => {
	it('changes only the keys in the file and leaves unchanged objects alone', () => {
		const p = planImport(
			[
				{ number: 'OBJ-000001', title: 'Tea cup', objectType: 'ceramic', materials: ['Porcelain'], dimensions: { heightMm: 70 } },
				{ number: 'OBJ-000002', title: 'Saucer' }
			],
			ctx()
		);
		expect(p.problems).toEqual([]);
		expect(p.counts).toEqual({ add: 0, update: 1, unchanged: 1 });
		expect(p.items[0].set).toEqual({ heightMm: 70 });
		expect(p.items[0].changes).toEqual(['dimensions.heightMm']);
	});

	it('changes user fields by code, keeps the others, and maps old custom fields to their user field', () => {
		const ctxUF = ctx();
		ctxUF.byNumber.set('OBJ-000001', { ...ctxUF.byNumber.get('OBJ-000001')!, userFields: { 'UF-0002': 4, 'UF-0009': 'secret' } });
		const p = planImport([{ number: 'OBJ-000001', userFields: { 'UF-0002': '5', 'UF-0003': 'x', 'UF-0009': 'changed' }, customFields: { text1: 'Smith family' } }], ctxUF);
		expect(p.problems).toEqual([]);
		// UF-0009 is not visible to this person (restricted) and UF-0003 is retired: both left alone, with warnings.
		expect(p.items[0].set).toEqual({ userFields: { 'UF-0001': 'Smith family', 'UF-0002': 5, 'UF-0009': 'secret' } });
		expect(p.items[0].changes).toEqual(['userFields.UF-0002', 'customFields.text1']);
		expect(p.warnings.map((w) => w.field)).toEqual(['userFields.UF-0003', 'userFields.UF-0009']);
	});

	it('sets hazards by name, adding unknown hazard types as new values, and the handling note', () => {
		const p = planImport([{ number: 'OBJ-000001', hazards: ['asbestos', 'Radium paint'], hazardNote: 'Keep bagged' }], ctx());
		expect(p.problems).toEqual([]);
		expect(p.items[0].set).toEqual({ hazardIds: { ref: 'lookups', list: 'hazard', labels: ['asbestos', 'Radium paint'] }, hazardNote: 'Keep bagged' });
		expect(p.newValues).toEqual(['Hazard type: Radium paint']);
		const known = planImport([{ number: 'OBJ-000001', hazards: ['Asbestos'] }], ctx());
		expect(known.items[0].set).toEqual({ hazardIds: [40] });
		// Hazards are matched within their own list: a material with the same name is not a hazard.
		const unchanged = planImport([{ number: 'OBJ-000001', hazards: [] }], ctx());
		expect(unchanged.counts.unchanged).toBe(1);
	});

	it('refuses a user field value of the wrong type', () => {
		const p = planImport([{ number: 'OBJ-000001', userFields: { 'UF-0002': 'heavy' } }], ctx());
		expect(p.problems[0]).toMatchObject({ field: 'userFields.UF-0002' });
	});

	it('clears with null, adds new pick list values and collections as references', () => {
		const p = planImport([{ number: 'OBJ-000001', tags: [], objectType: 'Glass', collection: { name: 'Smith family' } }], ctx());
		expect(p.items[0].set).toEqual({ subjectTags: [], objectTypeId: { ref: 'lookup', list: 'object_type', label: 'Glass' }, collectionGroupId: { ref: 'group', name: 'Smith family' } });
		expect(p.newValues).toEqual(['Collection: Smith family', 'Object type: Glass']);
	});

	it('moves by location code, takes parts along, and holds back unknown codes', () => {
		const moved = planImport([{ number: 'OBJ-000001', location: { code: 'hall' } }], ctx());
		expect(moved.items[0].moveTo).toBe(101);
		expect(moved.follows).toEqual([{ id: 2, number: 'OBJ-000002', from: 100, moveTo: 101 }]);
		const bad = planImport([{ number: 'OBJ-000001', location: { code: 'OLD' } }], ctx());
		expect(bad.unknownLocations).toEqual([{ row: 1, code: 'OLD', retired: true }]);
		const loan = planImport([{ number: 'OBJ-000001', location: { code: 'HALL' } }], { ...ctx(), onLoanLocationId: 101 });
		expect(loan.problems[0].field).toBe('location.code');
	});

	it('adds new objects as Received or Accessioned, and lists problems by object', () => {
		const p = planImport(
			[
				{ title: 'Spoon', location: { code: 'STORE-A' } },
				{ title: 'Fork', accessionNumber: '2026.1.1', location: { code: 'STORE-A' }, visibility: 'restricted' },
				{ number: 'OBJ-999999', title: 'Ghost' },
				{ title: 'No place' },
				{ number: 'OBJ-000001', title: ' ' }
			],
			ctx()
		);
		expect(p.counts.add).toBe(3);
		expect(p.items[0].add?.accessionNumber).toBeNull();
		expect(p.items[1].add?.accessionNumber).toBe('2026.1.1');
		expect(p.problems.map((x) => [x.row, x.field])).toEqual([
			[2, 'restrictedReason'],
			[3, 'number'],
			[4, 'location.code'],
			[5, 'title']
		]);
	});

	it('updates stories by id, adds those without, and refuses ids from other objects', () => {
		const p = planImport(
			[
				{
					number: 'OBJ-000001',
					stories: [{ id: 7, title: 'Grandma', markdown: 'New text' }, { title: 'Second story' }, { id: 99, title: 'Wrong' }],
					valuations: [{ amount: 120, valuedOn: '2026-01-01' }, { amount: 5 }]
				}
			],
			ctx()
		);
		expect(p.items[0].stories).toEqual([
			{ id: 7, set: { body: 'New text' } },
			{ id: null, set: { title: 'Second story' } }
		]);
		expect(p.items[0].valuations).toEqual([{ id: null, set: { amount: 120, valuedOn: '2026-01-01', currency: 'AUD' } }]);
		expect(p.problems.map((x) => x.field)).toEqual(['stories.2.id', 'valuations.1']);
	});

	it('does not change Exited or Deleted records, or the same object twice', () => {
		const c = ctx();
		c.byNumber.set('OBJ-000001', row({ status: 'exited' }));
		const p = planImport([{ number: 'OBJ-000001', title: 'Changed' }], c);
		expect(p.problems[0].message).toMatch(/read only/);
		const twice = planImport([{ number: 'OBJ-000002' }, { number: 'OBJ-000002' }], ctx());
		expect(twice.problems[0].message).toMatch(/already in the file/);
	});
});
