import {
	countObjects,
	listObjects,
	moveObjects,
	ObjectRuleError,
	setCollectionGroup,
	setVisibility,
	type ObjectFilters
} from '#lib/server/objects.ts';
import { filtersFromUrl, STATUS_SETS } from '#lib/server/object-filters.ts';
import { formContext, ids, optInt, optStr, str } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url, locals }) {
	const ctx = await formContext(['object_type', 'restricted_reason']);
	const { status, loc, base, attention } = filtersFromUrl(url.searchParams, ctx.locations, locals.user?.role === 'admin');
	const sp = url.searchParams;
	const filters: ObjectFilters = {
		...base,
		attention,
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
