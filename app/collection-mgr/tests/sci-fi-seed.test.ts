import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { planImport, readObjectsFile, type PlanContext } from '../src/lib/server/import-json.ts';

// The Sci-Fi sample file (seed/sci-fi) must pass the same checks as Import JSON:
// the schema, then a dry run against a collection that has the hitchhiker
// sample locations and nothing else.
const text = readFileSync(new URL('../seed/sci-fi/sci-fi-objects.json', import.meta.url), 'utf8');

function emptyCollection(): PlanContext {
	const codes = ['INTAKE', 'HALL', 'FOYER', 'EXHIB', 'STORE'];
	return {
		today: '2026-12-05',
		currency: 'AUD',
		defaultVisibility: 'private',
		onLoanLocationId: 999,
		locations: new Map([...codes.map((c, i) => [c, { id: 100 + i, active: true }] as const), ['ON-LOAN', { id: 999, active: true }]]),
		byNumber: new Map(),
		byAccession: new Map(),
		L: { label: new Map(), labelList: new Map(), location: new Map(), group: new Map(), party: new Map(), user: new Map(), rights: new Map(), userFields: [] },
		stories: new Map(),
		valuations: new Map(),
		parts: new Map()
	};
}

describe('Sci-Fi sample data', () => {
	it('matches the objects file schema and holds 2000 objects', () => {
		expect(readObjectsFile(text)).toHaveLength(2000);
	});

	it('passes the import dry run with only the sample locations', () => {
		const plan = planImport(readObjectsFile(text), emptyCollection());
		expect(plan.problems).toEqual([]);
		expect(plan.unknownLocations).toEqual([]);
		expect(plan.counts).toEqual({ add: 2000, update: 0, unchanged: 0 });
		expect(plan.newValues).toContain('Collection: Sci-Fi');
	});
});
