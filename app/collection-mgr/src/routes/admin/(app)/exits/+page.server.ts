/**
 * Object exit stage page: declined objects, exits in progress and completed exits. Bulk actions
 * start and complete exits (exits.ts).
 */

import { todayIn } from '#lib/format.ts';
import { completeExit, EXIT_SORTS, exitCounts, listExits, returnReasonId, startExit, type ExitTab } from '#lib/server/exits.ts';
import { parseDateRange, tableQuery } from '#lib/table.ts';
import { getLookups } from '#lib/server/lookups.ts';
import { ObjectRuleError } from '#lib/server/objects.ts';
import { displaySettings, ids, optDate, optInt, optStr } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

const TABS: ExitTab[] = ['progress', 'declined', 'done'];

export async function load({ url }) {
	const display = await displaySettings();
	const year = Number(todayIn(display.timeZone).slice(0, 4));
	const p = url.searchParams.get('tab') as ExitTab;
	const [counts, lookups, returnId] = await Promise.all([exitCounts(year), getLookups(['exit_reason']), returnReasonId()]);
	const tab: ExitTab = TABS.includes(p) ? p : counts.progress === 0 && counts.declined > 0 ? 'declined' : 'progress';
	const sp = url.searchParams;
	const t = tableQuery(sp, EXIT_SORTS, display.pageSize);
	const list = await listExits(tab, t.page, t.pageSize, {
		orderBy: t.sort ? { key: t.sort, dir: t.dir } : null,
		numberLike: sp.get('number') ?? '',
		titleLike: sp.get('title') ?? '',
		ownerLike: sp.get('owner') ?? '',
		toLike: sp.get('to') ?? '',
		reasonId: Number(sp.get('reason')) || null,
		decidedRange: parseDateRange(sp.get('decided')),
		dateRange: parseDateRange(sp.get('date')),
		timeZone: display.timeZone
	});
	return { tab, list, counts, year, display, reasons: lookups.exit_reason, returnId };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof ObjectRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

export const actions = {
	startExit: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => {
			const n = await startExit(
				ids(form),
				{
					reasonId: optInt(form, 'reasonId'),
					partyName: optStr(form, 'partyName'),
					exitDate: optDate(form, 'exitDate'),
					authorisedBy: optStr(form, 'authorisedBy'),
					note: optStr(form, 'note')
				},
				locals.user!.id
			);
			return `Exit started for ${n} object${n === 1 ? '' : 's'}. Complete it once ${n === 1 ? 'it has' : 'they have'} left.`;
		});
	},
	completeExit: async ({ request, locals }) => {
		const form = await request.formData();
		return run(async () => {
			const n = await completeExit(ids(form), optDate(form, 'exitDate'), locals.user!.id);
			return `${n} object${n === 1 ? '' : 's'} marked as exited.`;
		});
	}
};
