import { allAccessionNumbers, countObjects, dashboardCounts, listObjects, proposeAccessionNumbers, type ObjectFilters } from '#lib/server/objects.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { nextAcquisitionNumber, formatAccession } from '#lib/numbering.ts';
import { todayIn } from '#lib/format.ts';

const TABS = ['decision', 'approved', 'recent', 'declined'] as const;
type Tab = (typeof TABS)[number];

const FILTERS: Record<Tab, ObjectFilters> = {
	decision: { statuses: ['under_review'], decision: 'none', sort: 'oldest' },
	approved: { statuses: ['received', 'under_review'], decision: 'approved', sort: 'oldest' },
	recent: { statuses: ['accessioned'], sort: 'updated' },
	declined: { statuses: ['received', 'under_review'], decision: 'declined', sort: 'oldest' }
};

export async function load({ url }) {
	const display = await displaySettings();
	const year = Number(todayIn(display.timeZone).slice(0, 4));
	const p = url.searchParams.get('tab');
	const tab: Tab = (TABS as readonly string[]).includes(p ?? '') ? (p as Tab) : 'approved';
	const page = Number(url.searchParams.get('page') ?? 1) || 1;
	const [list, counts, decisionCount, used] = await Promise.all([
		listObjects({ ...FILTERS[tab], page }),
		dashboardCounts(display.waitingDays, year),
		countObjects(FILTERS.decision),
		allAccessionNumbers()
	]);
	const proposals = tab === 'approved' ? await proposeAccessionNumbers(list.rows.map((r) => r.id), false, year) : [];
	return {
		tab,
		list,
		display,
		year,
		counts: { decision: decisionCount, approved: counts.approved, declined: counts.declined, accessionedYear: counts.accessionedYear },
		nextNumber: formatAccession(year, nextAcquisitionNumber(used, year), 1),
		proposals: Object.fromEntries(proposals.map((x) => [x.id, { number: x.accessionNumber, parts: x.parts.length }]))
	};
}
