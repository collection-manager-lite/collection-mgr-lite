/**
 * Objects list: search, filters and paging from the address (object-filters.ts). An exact
 * object or accession number search jumps to the record. Bulk actions change visibility,
 * location and collection group.
 */

import {
	countObjects,
	listObjects,
	moveObjects,
	OBJECT_SORTS,
	ObjectRuleError,
	setCollectionGroup,
	setVisibility,
	type ObjectFilters
} from '#lib/server/objects.ts';
import { filtersFromUrl, STATUS_SETS } from '#lib/server/object-filters.ts';
import { formContext, ids, optInt, optStr, str } from '#lib/server/page-data.ts';
import { db, schema } from '#lib/server/db.ts';
import { getSetting } from '#lib/server/settings.ts';
import { tableQuery } from '#lib/table.ts';
import { fail, redirect } from '@sveltejs/kit';
import { inArray } from 'drizzle-orm';

export async function load({ url, locals }) {
	// A scanned barcode (or a typed object number) opens that object straight away.
	const q = url.searchParams.get('q')?.trim();
	if (q && [...url.searchParams.keys()].every((k) => k === 'q') && q.length <= 40) {
		const o = schema.object;
		const [hit] = await db()
			.select({ objectNumber: o.objectNumber, status: o.status })
			.from(o)
			.where(inArray(o.objectNumber, [...new Set([q, q.toUpperCase()])]))
			.limit(1);
		if (hit && (hit.status !== 'deleted' || locals.user?.role === 'admin')) redirect(303, `/admin/objects/${encodeURIComponent(hit.objectNumber)}`);
	}
	const ctx = await formContext(['object_type', 'restricted_reason', 'hazard']);
	const { status, loc, base, attention } = filtersFromUrl(url.searchParams, ctx.locations, locals.user?.role === 'admin');
	const sp = url.searchParams;
	const t = tableQuery(sp, OBJECT_SORTS, (await getSetting('records')).pageSize);
	const filters: ObjectFilters = {
		...base,
		attention,
		sort: status === 'collection' ? 'accession' : 'newest',
		orderBy: t.sort ? { key: t.sort, dir: t.dir } : null,
		page: t.page,
		pageSize: t.pageSize
	};
	const [list, missingCore, noImage, everything, missingCount, hazardousCount] = await Promise.all([
		listObjects(filters),
		countObjects({ ...base, attention: 'missing-core' }),
		countObjects({ ...base, attention: 'no-image' }),
		countObjects({ statuses: STATUS_SETS[status] }),
		countObjects({ ...base, missing: true }),
		countObjects({ ...base, hazardous: true })
	]);
	return { ...ctx, list, status, attention: filters.attention, counts: { missingCore, noImage, everything, missing: missingCount, hazardous: hazardousCount }, filters: { ...base, location: loc } };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (err) {
		if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
		throw err;
	}
}
const plural = (n: number) => `${n} object${n === 1 ? '' : 's'}`;

export const actions = {
	visibility: async ({ request, locals }) => {
		const form = await request.formData();
		const v = str(form, 'visibility');
		const vis = v === 'public' || v === 'restricted' ? v : 'private';
		return run(async () => `${plural(await setVisibility(ids(form), vis, optInt(form, 'restrictedReasonId'), locals.user!.id))} changed.`);
	},
	move: async ({ request, locals }) => {
		const form = await request.formData();
		const to = optInt(form, 'locationId');
		if (!to) return fail(400, { error: 'Choose where to move them.' });
		return run(async () => `${plural(await moveObjects(ids(form), to, optStr(form, 'reason'), form.get('includeParts') === 'on', locals.user!.id))} moved.`);
	},
	group: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await setCollectionGroup(ids(form), optInt(form, 'groupId'), locals.user!.id))} changed.`);
	}
};
