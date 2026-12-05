/** Pure helpers for the location tree (unit tested). */

export interface LocationRow {
	id: number;
	parentId: number | null;
	code: string;
	name: string;
	kind: string;
	sortOrder: number;
	active: boolean;
	isPublicDisplay: boolean;
	description?: string | null;
}

export interface LocationNode extends LocationRow {
	children: LocationNode[];
	depth: number;
	path: string;
}

/** Display label used in pickers: "Main Hall > Case 3 (CASE-3)". */
export function locationLabel(n: { path: string; code: string }): string {
	return `${n.path} (${n.code})`;
}

/** Arrange flat location rows into a tree, siblings in their saved order. */
export function buildTree(rows: LocationRow[]): LocationNode[] {
	const byParent = new Map<number | null, LocationRow[]>();
	for (const r of rows) {
		const list = byParent.get(r.parentId) ?? [];
		list.push(r);
		byParent.set(r.parentId, list);
	}
	const sort = (a: LocationRow, b: LocationRow) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
	const ids = new Set(rows.map((r) => r.id));
	const walk = (parentId: number | null, depth: number, prefix: string): LocationNode[] =>
		(byParent.get(parentId) ?? []).sort(sort).map((r) => {
			const path = prefix ? `${prefix} > ${r.name}` : r.name;
			return { ...r, depth, path, children: walk(r.id, depth + 1, path) };
		});
	// Rows whose parent is missing are shown at the top level rather than lost.
	const orphans = rows.filter((r) => r.parentId !== null && !ids.has(r.parentId)).map((r) => ({ ...r, parentId: null }));
	for (const o of orphans) {
		const list = byParent.get(null) ?? [];
		list.push(o);
		byParent.set(null, list);
	}
	return walk(null, 0, '');
}

/** The tree as a flat list in display order (each node followed by its children). */
export function flatten(nodes: LocationNode[]): LocationNode[] {
	return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

/** True when moving `id` under `newParentId` would put it inside itself. */
export function wouldCreateCycle(rows: LocationRow[], id: number, newParentId: number | null): boolean {
	let cur = newParentId;
	const parent = new Map(rows.map((r) => [r.id, r.parentId]));
	const seen = new Set<number>();
	while (cur !== null && cur !== undefined) {
		if (cur === id) return true;
		if (seen.has(cur)) return true;
		seen.add(cur);
		cur = parent.get(cur) ?? null;
	}
	return false;
}

export const LOCATION_KINDS = [
	{ value: 'site', label: 'Site' },
	{ value: 'building', label: 'Building' },
	{ value: 'room', label: 'Room' },
	{ value: 'display', label: 'Display' },
	{ value: 'storage', label: 'Storage' },
	{ value: 'unit', label: 'Unit (shelf, drawer, box)' }
] as const;
