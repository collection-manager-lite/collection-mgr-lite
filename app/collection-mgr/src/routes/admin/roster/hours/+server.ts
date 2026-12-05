/**
 * Hours CSV for roster managers: rostered hours per person between two dates.
 */

import { toCsv } from '#lib/csv.ts';
import { canManageRoster, isDay } from '#lib/roster.ts';
import { audit } from '#lib/server/audit.ts';
import { hoursReport } from '#lib/server/roster.ts';
import { error } from '@sveltejs/kit';

/** Hours per person and duty for a date range, as CSV. Roster managers only. */
export async function GET({ url, locals }) {
	if (!canManageRoster(locals.user)) error(403, 'Only roster managers can download hours.');
	const from = url.searchParams.get('from');
	const to = url.searchParams.get('to');
	if (!isDay(from) || !isDay(to) || to < from) error(400, 'Choose a From and To date.');
	const rows = await hoursReport(from, to);
	await audit({ userId: locals.user!.id, table: 'roster_entry', recordId: 'hours', action: 'export', note: `Hours ${from} to ${to}, ${rows.length} rows` });
	const csv = toCsv(
		['Person', 'Job role', 'Duty', 'Duties', 'Hours'],
		rows.map((r) => [r.person, r.jobRole, r.duty, r.count, r.hours])
	);
	return new Response(csv, {
		headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="roster-hours-${from}-to-${to}.csv"` }
	});
}
