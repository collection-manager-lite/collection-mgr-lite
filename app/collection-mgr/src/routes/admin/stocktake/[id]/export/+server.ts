/**
 * Stocktake report as CSV. Recorded in the change history.
 */

import { toCsv } from '#lib/csv.ts';
import { formatDateTime } from '#lib/format.ts';
import { audit } from '#lib/server/audit.ts';
import { getSetting } from '#lib/server/settings.ts';
import { getStocktake, lateScans, stocktakeItems, unknownCodes } from '#lib/server/stocktake.ts';
import { METHOD_LABELS, RESULT_LABELS } from '#lib/stocktake.ts';
import { error, redirect } from '@sveltejs/kit';

/** The stocktake report as CSV: one row per object, then the unknown codes, then scans that arrived late. */
export async function GET({ params, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Stocktake not found');
	const rec = await getStocktake(id);
	if (!rec) error(404, 'Stocktake not found');
	const [items, unknown, late, regional] = await Promise.all([stocktakeItems(id), unknownCodes(id), lateScans(id), getSetting('regional')]);
	const when = (d: Date | null) => (d ? formatDateTime(d, regional.dateFormat, regional.timeZone) : '');
	const review = (r: string | null) => (r === 'moved' ? 'Moved to where found' : r === 'left' ? 'Left as recorded' : '');
	const header = ['Result', 'Object number', 'Accession number', 'Title', 'Expected here', 'Recorded location', 'Found in', 'Found at', 'Found by', 'How', 'Condition', 'Note', 'Review'];
	const rows: unknown[][] = items
		.filter((i) => i.result)
		.map((i) => [
			RESULT_LABELS[i.result!],
			i.objectNumber,
			i.accessionNumber ?? '',
			i.title,
			i.expected ? 'Yes' : 'No',
			i.currentLocation ?? '',
			i.foundLocation ?? '',
			when(i.foundAt),
			i.foundByName ?? '',
			i.method ? METHOD_LABELS[i.method] : '',
			i.conditionLabel ?? '',
			i.note ?? '',
			review(i.review)
		]);
	for (const u of unknown) rows.push(['Unknown code', u.code, '', '', 'No', '', '', when(u.last_at), u.last_by ?? '', `Scanned ${u.times} time${u.times === 1 ? '' : 's'}`, '', '', '']);
	for (const l of late)
		rows.push([
			'Arrived late (not counted)',
			l.objectNumber ?? l.code ?? '',
			'',
			l.title ?? '',
			'',
			'',
			l.locationName ?? '',
			when(l.happenedAt),
			l.name ?? '',
			l.action === 'not_found' ? 'Tick taken off' : 'Found',
			'',
			`Arrived ${when(l.receivedAt)}`,
			''
		]);
	await audit({ userId: locals.user.id, table: 'stocktake', recordId: id, action: 'export', note: `${rows.length} rows` });
	return new Response(toCsv(header, rows), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="stocktake-${rec.stocktake.stocktakeNumber}.csv"`,
			'cache-control': 'no-store'
		}
	});
}
