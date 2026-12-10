/**
 * CSV export of the objects matching the Objects list filters (valuations excluded). Recorded
 * in the change history.
 */

import { CSV_BOM, csvLine } from '#lib/csv.ts';
import { todayIn } from '#lib/format.ts';
import { audit } from '#lib/server/audit.ts';
import { exportObjects } from '#lib/server/export.ts';
import { filtersFromUrl } from '#lib/server/object-filters.ts';
import { locationOptions } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import { redirect } from '@sveltejs/kit';

/** CSV export of the Objects list with the same filters as on screen (all pages). */
export async function GET({ url, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const { base, attention } = filtersFromUrl(url.searchParams, await locationOptions(), locals.user.role === 'admin');
	const { header, count, chunks } = await exportObjects({ ...base, attention }, locals.user.id);
	await audit({ userId: locals.user.id, table: 'object', recordId: 'export', action: 'export', note: `${count} objects` });
	const day = todayIn((await getSetting('regional')).timeZone);
	// Streamed a chunk at a time, so very large collections never sit in memory as one file.
	const enc = new TextEncoder();
	const it = chunks();
	let started = false;
	const body = new ReadableStream<Uint8Array>({
		async pull(ctrl) {
			if (!started) {
				started = true;
				ctrl.enqueue(enc.encode(CSV_BOM + csvLine(header)));
				return;
			}
			const next = await it.next();
			if (next.done) ctrl.close();
			else ctrl.enqueue(enc.encode(next.value.map(csvLine).join('')));
		},
		async cancel() {
			await it.return(undefined);
		}
	});
	return new Response(body, {
		headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="objects-${day}.csv"`, 'cache-control': 'no-store' }
	});
}
