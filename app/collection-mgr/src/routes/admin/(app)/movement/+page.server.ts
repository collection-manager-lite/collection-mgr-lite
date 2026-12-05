/**
 * Locations and movement stage page: objects by location, recent moves, and the bulk `move`
 * action that records a movement for each selected object and its parts.
 */

import { listObjects, moveObjects, OBJECT_SORTS, objectCountsByLocation, ObjectRuleError, recentMoves } from '#lib/server/objects.ts';
import { tableQuery } from '#lib/table.ts';
import { displaySettings, ids, locationOptions, optInt, optStr } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const [locations, counts, display] = await Promise.all([locationOptions(), objectCountsByLocation(), displaySettings()]);
	// Totals include everything inside a location.
	const totals: Record<number, number> = {};
	for (const l of locations) {
		totals[l.id] = locations.filter((x) => x.id === l.id || x.path.startsWith(l.path + ' > ')).reduce((n, x) => n + (counts[x.id] ?? 0), 0);
	}
	const selectedId = Number(url.searchParams.get('location')) || null;
	const t = tableQuery(url.searchParams, OBJECT_SORTS, display.pageSize);
	const selected = locations.find((l) => l.id === selectedId) ?? null;
	const [contents, moves] = await Promise.all([
		selected
			? listObjects({
					statuses: ['received', 'under_review', 'accessioned'],
					locationIds: [selected.id],
					sort: 'accession',
					orderBy: t.sort ? { key: t.sort, dir: t.dir } : null,
					numberLike: url.searchParams.get('number') ?? '',
					titleLike: url.searchParams.get('title') ?? '',
					page: t.page,
					pageSize: t.pageSize
				})
			: null,
		recentMoves({ locationId: selected?.id, limit: 10 })
	]);
	return { locations, counts, totals, selected, contents, moves, display };
}

export const actions = {
	move: async ({ request, locals }) => {
		const form = await request.formData();
		const to = optInt(form, 'locationId');
		if (!to) return fail(400, { error: 'Choose where to move them.' });
		try {
			const n = await moveObjects(ids(form), to, optStr(form, 'reason'), form.get('includeParts') === 'on', locals.user!.id);
			return { ok: `${n} object${n === 1 ? '' : 's'} moved.` };
		} catch (err) {
			if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
			throw err;
		}
	}
};
