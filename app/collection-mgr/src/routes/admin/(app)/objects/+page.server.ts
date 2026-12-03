import {
	countObjects,
	listObjects,
	moveObjects,
	ObjectRuleError,
	setCollectionGroup,
	setVisibility,
	type ObjectFilters,
	type ObjectStatus
} from '#lib/server/objects.ts';
import { formContext, ids, optInt, optStr, str } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

const STATUS_SETS: Record<string, ObjectStatus[]> = {
	collection: ['accessioned'],
	entry: ['received', 'under_review'],
	all: ['received', 'under_review', 'accessioned', 'exited'],
	deleted: ['deleted']
};

export async function load({ url, locals }) {
	const ctx = await formContext(['object_type', 'restricted_reason']);
	const sp = url.searchParams;
	let status = sp.get('status') ?? 'collection';
	if (!STATUS_SETS[status] || (status === 'deleted' && locals.user?.role !== 'admin')) status = 'collection';
	const loc = Number(sp.get('location')) || null;
	// A location includes everything inside it.
	let locationIds: number[] | null = null;
	if (loc) {
		const all = new Set([loc]);
		for (const l of ctx.locations) {
			const parentPath = ctx.locations.find((x) => x.id === loc)?.path;
			if (parentPath && l.path.startsWith(parentPath + ' > ')) all.add(l.id);
		}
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
		groupId: Number(sp.get('group')) || null
	};
	const filters: ObjectFilters = {
		...base,
		attention: attention === 'missing-core' || attention === 'no-image' ? attention : null,
		sort: status === 'collection' ? 'accession' : 'newest',
		page: Number(sp.get('page') ?? 1) || 1
	};
	const [list, missingCore, noImage, everything] = await Promise.all([
		listObjects(filters),
		countObjects({ ...base, attention: 'missing-core' }),
		countObjects({ ...base, attention: 'no-image' }),
		countObjects({ statuses: STATUS_SETS[status] })
	]);
	return { ...ctx, list, status, attention: filters.attention, counts: { missingCore, noImage, everything }, filters: { ...base, location: loc } };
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
