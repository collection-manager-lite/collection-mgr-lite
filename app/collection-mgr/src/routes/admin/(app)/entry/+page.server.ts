import { countObjects, decide, listObjects, ObjectRuleError, startReview, type ObjectFilters } from '#lib/server/objects.ts';
import { displaySettings, ids, optStr } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

const TABS = ['all', 'received', 'review'] as const;

export async function load({ url }) {
	const display = await displaySettings();
	const tabParam = url.searchParams.get('tab');
	const tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as (typeof TABS)[number]) : 'all';
	const waitingOnly = url.searchParams.get('waiting') === '1';
	const base: ObjectFilters = { statuses: ['received', 'under_review'], decision: 'none', waitingDays: display.waitingDays };
	const filters: ObjectFilters = {
		...base,
		statuses: tab === 'received' ? ['received'] : tab === 'review' ? ['under_review'] : base.statuses,
		q: url.searchParams.get('q') ?? '',
		attention: waitingOnly ? 'waiting' : null,
		sort: url.searchParams.get('sort') === 'newest' ? 'newest' : 'oldest',
		page: Number(url.searchParams.get('page') ?? 1) || 1
	};
	const [list, all, received, review, waiting] = await Promise.all([
		listObjects(filters),
		countObjects(base),
		countObjects({ ...base, statuses: ['received'] }),
		countObjects({ ...base, statuses: ['under_review'] }),
		countObjects({ ...base, attention: 'waiting' })
	]);
	return { list, tab, waitingOnly, counts: { all, received, review, waiting }, q: filters.q, sort: filters.sort, display };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (err) {
		if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export const actions = {
	review: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await startReview(ids(form), locals.user!.id), 'object')} moved to Under review.`);
	},
	approve: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await decide(ids(form), 'approved', optStr(form, 'note'), locals.user!.id), 'object')} approved. They now wait in Accessioning.`);
	},
	decline: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await decide(ids(form), 'declined', optStr(form, 'note'), locals.user!.id), 'object')} declined. Return them to their owner.`);
	}
};
