import { describe, expect, it } from 'vitest';
import { buildTree, flatten, wouldCreateCycle } from '../src/lib/server/location-tree.ts';

const row = (id: number, parentId: number | null, name: string, sortOrder = 10) => ({
	id,
	parentId,
	code: `L${id}`,
	name,
	kind: 'room',
	sortOrder,
	active: true,
	isPublicDisplay: false
});
const rows = [row(1, null, 'Museum'), row(2, 1, 'Gallery 2', 20), row(3, 1, 'Gallery 1', 10), row(4, 3, 'Case 4'), row(5, null, 'Intake', 5)];

describe('location tree', () => {
	it('builds an ordered tree with paths', () => {
		const flat = flatten(buildTree(rows));
		expect(flat.map((n) => n.path)).toEqual(['Intake', 'Museum', 'Museum > Gallery 1', 'Museum > Gallery 1 > Case 4', 'Museum > Gallery 2']);
		expect(flat.find((n) => n.id === 4)?.depth).toBe(2);
	});
	it('keeps rows whose parent is missing', () => {
		expect(flatten(buildTree([row(9, 99, 'Lost')])).map((n) => n.name)).toEqual(['Lost']);
	});
	it('detects cycles', () => {
		expect(wouldCreateCycle(rows, 1, 4)).toBe(true);
		expect(wouldCreateCycle(rows, 3, 3)).toBe(true);
		expect(wouldCreateCycle(rows, 4, 2)).toBe(false);
		expect(wouldCreateCycle(rows, 4, null)).toBe(false);
	});
});
