/**
 * Objects list filters read from the address, so the list, its CSV and JSON export and label
 * printing all select exactly the same objects.
 */

import type { LocationOption } from './page-data';
import { isObjectStatus, type ObjectFilters, type ObjectStatus } from './objects';

export const STATUS_SETS: Record<string, ObjectStatus[]> = {
	collection: ['accessioned'],
	entry: ['received', 'under_review'],
	all: ['received', 'under_review', 'accessioned', 'exited'],
	deleted: ['deleted']
};

/** Read the Objects list filters from the address, shared by the list, its CSV export and label printing. */
export function filtersFromUrl(sp: URLSearchParams, locations: LocationOption[], isAdmin: boolean) {
	const missing = sp.get('missing') === '1';
	// Missing objects can be at any stage, so that filter starts from all objects.
	let status = sp.get('status') ?? (missing ? 'all' : 'collection');
	if (!STATUS_SETS[status] || (status === 'deleted' && !isAdmin)) status = 'collection';
	const loc = Number(sp.get('location')) || null;
	// A location includes everything inside it.
	let locationIds: number[] | null = null;
	if (loc) {
		const all = new Set([loc]);
		const parentPath = locations.find((x) => x.id === loc)?.path;
		for (const l of locations) if (parentPath && l.path.startsWith(parentPath + ' > ')) all.add(l.id);
		locationIds = [...all];
	}
	const vis = sp.get('visibility');
	const attention = sp.get('attention');
	const base: ObjectFilters = {
		statuses: STATUS_SETS[status],
		q: sp.get('q') ?? '',
		objectTypeId: Number(sp.get('type')) || null,
		locationIds,
		visibility: vis === 'public' || vis === 'private' || vis === 'restricted' ? vis : null,
		groupId: Number(sp.get('group')) || null,
		// Column filters from the table headers.
		numberLike: sp.get('number') ?? '',
		titleLike: sp.get('title') ?? '',
		state: isObjectStatus(sp.get('state')) && STATUS_SETS[status].includes(sp.get('state') as ObjectStatus) ? (sp.get('state') as ObjectStatus) : null,
		missing,
		// Hazards column filter (with any, without, or one hazard type by id) and the Hazardous chip,
		// which sets the same parameter.
		hazardous: sp.get('hazards') === 'with' ? true : sp.get('hazards') === 'without' ? false : null,
		hazardId: Number(sp.get('hazards')) || null,
		record: sp.get('record') === 'complete' || sp.get('record') === 'incomplete' ? (sp.get('record') as 'complete' | 'incomplete') : null
	};
	const att: ObjectFilters['attention'] = attention === 'missing-core' || attention === 'no-image' ? attention : null;
	return { status, loc, base, attention: att };
}
